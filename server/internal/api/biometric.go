package api

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"github.com/go-webauthn/webauthn/protocol"
	wa "github.com/go-webauthn/webauthn/webauthn"
	"life-gamification/server/internal/auth"
	"net/http"
	"net/url"
	"time"
)

func relyingParty(origin string) (*wa.WebAuthn, error) {
	if origin == "" {
		return nil, nil
	}
	u, e := url.Parse(origin)
	if e != nil || u.Hostname() == "" || u.Scheme != "https" || origin != "https://"+u.Host {
		return nil, bad
	}
	return wa.New(&wa.Config{RPDisplayName: "LifeOS", RPID: u.Hostname(), RPOrigins: []string{origin}, AuthenticatorSelection: protocol.AuthenticatorSelection{UserVerification: protocol.VerificationRequired, AuthenticatorAttachment: protocol.Platform}})
}

type wrapped struct {
	IV     []byte `json:"ivB64"`
	Cipher []byte `json:"ciphertextB64"`
}
type biometric struct {
	Credential         *wa.Credential
	Wrapped            wrapped
	Session            *wa.SessionData
	Binding, Operation string
	Expires            time.Time
}

func (p *player) WebAuthnID() []byte          { return []byte(p.ID) }
func (p *player) WebAuthnName() string        { return p.ID }
func (p *player) WebAuthnDisplayName() string { return p.ID }
func (p *player) WebAuthnCredentials() []wa.Credential {
	if p.Bio.Credential == nil {
		return nil
	}
	return []wa.Credential{*p.Bio.Credential}
}
func (a *server) biometrics(w http.ResponseWriter, r *http.Request, id string) error {
	if a.rp == nil {
		http.Error(w, "WebAuthn origin not configured", 503)
		return nil
	}
	var in struct {
		CredentialID                                                                []byte
		ClientDataJSONB64, AttestationObjectB64, AuthenticatorDataB64, SignatureB64 []byte
		Wrapped                                                                     wrapped
	}
	if e := read(r, &in); e != nil {
		return e
	}
	ctx := r.Context()
	p, e := a.load(ctx, id)
	if e != nil {
		return e
	}
	op, step := r.PathValue("op"), r.PathValue("step")
	if op != "register" && op != "unlock" {
		return bad
	}
	rev := p.Revision
	now := time.Now().UTC()
	binding := auth.SessionBinding(r)
	var result any
	if step == "options" {
		var s *wa.SessionData
		if op == "register" {
			_, s, e = a.rp.BeginRegistration(&p)
		} else {
			if p.Bio.Credential == nil || !bytes.Equal(in.CredentialID, p.Bio.Credential.ID) {
				return unauthorized
			}
			_, s, e = a.rp.BeginLogin(&p, wa.WithUserVerification(protocol.VerificationRequired))
		}
		if e != nil {
			return e
		}
		challenge, e := base64.RawURLEncoding.DecodeString(s.Challenge)
		if e != nil {
			return e
		}
		p.Bio.Session, p.Bio.Operation, p.Bio.Binding, p.Bio.Expires = s, op, binding, now.Add(3*time.Minute)
		result = obj{"challengeB64": challenge}
	} else if step == "finish" {
		s := p.Bio.Session
		if s == nil || binding != p.Bio.Binding || op != p.Bio.Operation || !now.Before(p.Bio.Expires) {
			return unauthorized
		}
		url64 := base64.RawURLEncoding.EncodeToString
		response := obj{"clientDataJSON": url64(in.ClientDataJSONB64)}
		cred := obj{"type": "public-key", "id": url64(in.CredentialID), "rawId": url64(in.CredentialID), "response": response}
		if op == "register" {
			if len(in.Wrapped.IV) != 12 || len(in.Wrapped.Cipher) != 48 {
				return bad
			}
			response["attestationObject"] = url64(in.AttestationObjectB64)
			b, e := json.Marshal(cred)
			if e != nil {
				return e
			}
			parsed, e := protocol.ParseCredentialCreationResponseBytes(b)
			if e != nil {
				return bad
			}
			c, e := a.rp.CreateCredential(&p, *s, parsed)
			if e != nil {
				return unauthorized
			}
			p.Bio.Credential, p.Bio.Wrapped = c, in.Wrapped
			result = obj{}
		} else {
			response["authenticatorData"], response["signature"] = url64(in.AuthenticatorDataB64), url64(in.SignatureB64)
			b, e := json.Marshal(cred)
			if e != nil {
				return e
			}
			parsed, e := protocol.ParseCredentialRequestResponseBytes(b)
			if e != nil {
				return bad
			}
			c, e := a.rp.ValidateLogin(&p, *s, parsed)
			if e != nil || c.Authenticator.CloneWarning {
				return unauthorized
			}
			p.Bio.Credential = c
			result = p.Bio.Wrapped
		}
		p.Bio.Session = nil
	} else {
		return bad
	}
	if e = a.save(ctx, &p, nil, rev, now); e != nil {
		return e
	}
	reply(w, result)
	return nil
}
