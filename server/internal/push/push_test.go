package push

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"io"
	"math/big"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func newSender(t *testing.T) Sender {
	t.Helper()
	key, err := NewKey()
	if err != nil {
		t.Fatal(err)
	}
	s, err := NewSender(key)
	if err != nil {
		t.Fatal(err)
	}
	return s
}

func TestSend(t *testing.T) {
	s := newSender(t)
	status, got := http.StatusCreated, (*http.Request)(nil)
	service := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if b, _ := io.ReadAll(r.Body); len(b) > 0 {
			t.Errorf("a message with content: %q", b)
		}
		got = r
		w.Header().Set("Location", "/elsewhere")
		w.WriteHeader(status)
		io.WriteString(w, "the reason")
	}))
	defer service.Close()
	s.Client.Transport = service.Client().Transport
	send := func() error {
		return s.Send(t.Context(), service.URL+"/secret-address", "https://life.example", 4*time.Hour)
	}
	if err := send(); err != nil {
		t.Fatal(err)
	}
	if got.Method != "POST" || got.URL.Path != "/secret-address" || got.ContentLength != 0 || got.Header.Get("TTL") != "14400" || got.Header.Get("Topic") != "reminder" {
		t.Fatalf("request %s %s %v", got.Method, got.URL, got.Header)
	}

	// What a push service checks: the key belongs to the subscription, and the token is signed with it.
	token, key, _ := strings.Cut(strings.TrimPrefix(got.Header.Get("Authorization"), "vapid t="), ", k=")
	raw, err := text.DecodeString(key)
	if err != nil || key != s.Public || len(raw) != 65 {
		t.Fatalf("key %q %v", key, err)
	}
	public, err := ecdsa.ParseUncompressedPublicKey(elliptic.P256(), raw)
	if err != nil {
		t.Fatal(err)
	}
	parts := strings.Split(token, ".")
	signature, _ := text.DecodeString(parts[2])
	sum := sha256.Sum256([]byte(parts[0] + "." + parts[1]))
	if len(signature) != 64 || !ecdsa.Verify(public, sum[:], new(big.Int).SetBytes(signature[:32]), new(big.Int).SetBytes(signature[32:])) {
		t.Fatal("wrong signature")
	}
	var claims struct {
		Aud, Sub string
		Exp      int64
	}
	b, _ := text.DecodeString(parts[1])
	if err := json.Unmarshal(b, &claims); err != nil || claims.Aud != service.URL || claims.Sub != "https://life.example" {
		t.Fatalf("claims %s %v", b, err)
	}
	if left := time.Until(time.Unix(claims.Exp, 0)); left < time.Hour || left > 24*time.Hour {
		t.Fatalf("valid for %v", left)
	}

	for _, status = range []int{404, 410} {
		if err := send(); !errors.Is(err, ErrGone) {
			t.Fatalf("%d: %v", status, err)
		}
	}
	// The address is a secret of the device, so it must not get into the log.
	for _, status = range []int{307, 403, 500} {
		if err := send(); err == nil || errors.Is(err, ErrGone) || !strings.Contains(err.Error(), "the reason") || strings.Contains(err.Error(), "secret") {
			t.Fatalf("%d: %v", status, err)
		}
		if got.URL.Path != "/secret-address" {
			t.Fatal("followed a redirect")
		}
	}
	service.Close()
	if err := send(); err == nil || strings.Contains(err.Error(), "secret") {
		t.Fatalf("unreachable: %v", err)
	}
}

func TestKeyStaysTheSame(t *testing.T) {
	key, err := NewKey()
	if err != nil {
		t.Fatal(err)
	}
	a, errA := NewSender(key)
	b, errB := NewSender(key)
	if errA != nil || errB != nil || a.Public != b.Public || a.Public == newSender(t).Public {
		t.Fatal(errA, errB, a.Public, b.Public)
	}
	for _, wrong := range []string{"", "not base64!", "AAAA"} {
		if _, err := NewSender(wrong); err == nil {
			t.Errorf("took %q", wrong)
		}
	}
}

func TestKnown(t *testing.T) {
	for endpoint, want := range map[string]bool{
		"https://fcm.googleapis.com/fcm/send/abc:def":                 true,
		"https://updates.push.services.mozilla.com/wpush/v2/abc":      true,
		"https://web.push.apple.com/abc":                              true,
		"https://wns2-by3p.notify.windows.com/w/?token=abc":           true,
		"http://fcm.googleapis.com/fcm/send/abc":                      false,
		"https://fcm.googleapis.com:8443/fcm/send/abc":                false,
		"https://someone@fcm.googleapis.com/fcm/send/abc":             false,
		"https://storage.googleapis.com/abc":                          false,
		"https://evilpush.apple.com/abc":                              false,
		"https://web.push.apple.com.example.com/abc":                  false,
		"https://127.0.0.1/abc":                                       false,
		"https://localhost/abc":                                       false,
		"/abc":                                                        false,
		"":                                                            false,
		"https://fcm.googleapis.com/" + strings.Repeat("a", 2048):     false,
		"https://example.com/#.push.apple.com":                        false,
		"https://example.com\\.push.apple.com/abc":                    false,
		"https://169.254.169.254/latest?x=https://web.push.apple.com": false,
	} {
		if Known(endpoint) != want {
			t.Errorf("Known(%.80q) is %v", endpoint, !want)
		}
	}
}
