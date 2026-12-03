package api

import (
	"encoding/base64"
	"encoding/json"
	"github.com/google/uuid"
	"life-gamification/server/internal/store"
	"net/http"
	"net/url"
	"strings"
	"time"
)

func (a *server) vault(w http.ResponseWriter, r *http.Request, id string) error {
	scope := r.PathValue("scope")
	if scope != "cha_contacts" && scope != "soul_chronicle" {
		return bad
	}
	ctx := r.Context()
	if r.Method == "GET" {
		v, e := a.s.GetDoc(ctx, store.Vault, id, scope)
		if e != nil {
			return e
		}
		reply(w, v)
		return nil
	}
	var v struct {
		Version   int    `json:"version"`
		Scope     string `json:"scope"`
		IV        string `json:"ivB64"`
		Cipher    string `json:"ciphertextB64"`
		UpdatedAt string `json:"updatedAt"`
	}
	if e := read(r, &v); e != nil {
		return e
	}
	iv, e := base64.StdEncoding.Strict().DecodeString(v.IV)
	cipher, f := base64.StdEncoding.Strict().DecodeString(v.Cipher)
	_, g := time.Parse(time.RFC3339Nano, v.UpdatedAt)
	if e != nil || f != nil || g != nil || len(iv) != 12 || len(cipher) < 16 || v.Scope != scope || v.Version != 1 {
		return bad
	}
	b, e := json.Marshal(v)
	if e != nil {
		return e
	}
	if e = a.s.PutDoc(ctx, store.Vault, id, scope, b); e != nil {
		return e
	}
	w.WriteHeader(204)
	return nil
}
func (a *server) skills(w http.ResponseWriter, r *http.Request, id string) error {
	ctx := r.Context()
	if r.Method == "GET" {
		v, e := a.s.ListDocs(ctx, store.Skills, id)
		if e != nil {
			return e
		}
		if v == nil {
			v = []json.RawMessage{}
		}
		reply(w, v)
		return nil
	}
	var in struct {
		Name         string
		ArtifactUrls []string
	}
	if e := read(r, &in); e != nil {
		return e
	}
	in.Name = strings.TrimSpace(in.Name)
	if in.Name == "" || len(in.Name) > 120 || len(in.ArtifactUrls) > 32 {
		return bad
	}
	for _, s := range in.ArtifactUrls {
		u, e := url.ParseRequestURI(s)
		if e != nil || u.Scheme != "https" || u.Hostname() == "" || u.User != nil || strings.ContainsAny(s, "\\\r\n\t ") || len(s) > 2048 {
			return bad
		}
	}
	if in.ArtifactUrls == nil {
		in.ArtifactUrls = []string{}
	}
	k := uuid.NewString()
	v := obj{"id": k, "name": in.Name, "artifactUrls": in.ArtifactUrls, "xp": 0, "mastery": 0, "practiceMinutes": 0, "certificateIds": []string{}, "lastPracticedAt": time.Now().UTC()}
	b, e := json.Marshal(v)
	if e != nil {
		return e
	}
	if e = a.s.PutDoc(ctx, store.Skills, id, k, b); e != nil {
		return e
	}
	reply(w, v)
	return nil
}
