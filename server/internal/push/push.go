// Package push sends messages without content to browsers (Web Push, RFC 8030), signed with a key of
// this server (VAPID, RFC 8292). The device writes the text itself, so push services learn nothing about a player.
package push

import (
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
)

// ErrGone means that the device takes no more messages: forget its endpoint.
var ErrGone = errors.New("push: the device has unsubscribed")

var text = base64.RawURLEncoding

// NewKey makes a key for Sender, in the form in which it is stored.
func NewKey() (string, error) {
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		return "", err
	}
	b, err := key.Bytes()
	return text.EncodeToString(b), err
}

// Sender signs and sends messages.
type Sender struct {
	key    *ecdsa.PrivateKey
	Public string // what a browser needs to subscribe
	Client *http.Client
}

// NewSender takes a key of NewKey.
func NewSender(key string) (Sender, error) {
	b, err := text.DecodeString(key)
	if err != nil {
		return Sender{}, err
	}
	private, err := ecdsa.ParseRawPrivateKey(elliptic.P256(), b)
	if err != nil {
		return Sender{}, err
	}
	public, err := private.PublicKey.Bytes()
	return Sender{key: private, Public: text.EncodeToString(public), Client: &http.Client{
		Timeout:       10 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}}, err
}

// Known says whether an endpoint belongs to the push service of a browser: Chrome and most others, Firefox,
// Safari and Edge. Endpoints come from clients, and this server must not call any address a client names.
func Known(endpoint string) bool {
	u, err := url.Parse(endpoint)
	if err != nil || len(endpoint) > 2048 || u.Scheme != "https" || u.User != nil || u.Host != u.Hostname() {
		return false
	}
	if u.Host == "fcm.googleapis.com" {
		return true
	}
	for _, service := range []string{".push.services.mozilla.com", ".push.apple.com", ".notify.windows.com"} {
		if strings.HasSuffix(u.Host, service) {
			return true
		}
	}
	return false
}

// Send wakes up a device. The push service keeps the message that long while the device is off, and only the
// latest one. contact is an https address for the people who run the push service. Errors never name the endpoint.
func (s Sender) Send(ctx context.Context, endpoint, contact string, keep time.Duration) error {
	r, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, nil)
	if err != nil {
		return errors.New("push: invalid endpoint")
	}
	token, err := s.token(r.URL.Scheme+"://"+r.URL.Host, contact)
	if err != nil {
		return err
	}
	r.Header.Set("Authorization", "vapid t="+token+", k="+s.Public)
	r.Header.Set("TTL", strconv.Itoa(int(keep.Seconds())))
	r.Header.Set("Topic", "reminder")
	res, err := s.Client.Do(r)
	if e, ok := errors.AsType[*url.Error](err); ok {
		return fmt.Errorf("push: %s: %w", r.URL.Host, e.Err)
	}
	if err != nil {
		return err
	}
	defer res.Body.Close()
	switch {
	case res.StatusCode == http.StatusNotFound, res.StatusCode == http.StatusGone:
		return ErrGone
	case res.StatusCode/100 != 2:
		why, _ := io.ReadAll(io.LimitReader(res.Body, 200))
		return fmt.Errorf("push: %s answered %s: %q", r.URL.Host, res.Status, why)
	}
	return nil
}

// token proves to one push service that a message comes from the owner of the key.
func (s Sender) token(service, contact string) (string, error) {
	claims, err := json.Marshal(map[string]any{"aud": service, "exp": time.Now().Add(12 * time.Hour).Unix(), "sub": contact})
	if err != nil {
		return "", err
	}
	signed := text.EncodeToString([]byte(`{"typ":"JWT","alg":"ES256"}`)) + "." + text.EncodeToString(claims)
	sum := sha256.Sum256([]byte(signed))
	a, b, err := ecdsa.Sign(rand.Reader, s.key, sum[:])
	if err != nil {
		return "", err
	}
	return signed + "." + text.EncodeToString(append(a.FillBytes(make([]byte, 32)), b.FillBytes(make([]byte, 32))...)), nil
}
