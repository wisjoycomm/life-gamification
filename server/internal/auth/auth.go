// Package auth manages password hashes and opaque, revocable session cookies.
package auth

import (
	"context"
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"life-gamification/server/internal/store"
	"net/http"
	"strings"
	"time"
)

const cookieName = "__Host-lifeos"
const lifetime = 7 * 24 * time.Hour

func derive(password string, salt []byte) []byte {
	key, err := pbkdf2.Key(sha256.New, password, salt, 600000, 32)
	if err != nil {
		panic(err)
	}
	return key
}
func Hash(password string) string {
	var salt [16]byte
	rand.Read(salt[:])
	return "pbkdf2-sha256:600000:" + hex.EncodeToString(salt[:]) + ":" + hex.EncodeToString(derive(password, salt[:]))
}
func Matches(hash, password string) bool {
	p := strings.Split(hash, ":")
	if len(p) != 4 || p[0] != "pbkdf2-sha256" || p[1] != "600000" {
		return false
	}
	s, e := hex.DecodeString(p[2])
	h, f := hex.DecodeString(p[3])
	return e == nil && f == nil && len(s) == 16 && len(h) == 32 && subtle.ConstantTimeCompare(derive(password, s), h) == 1
}
func digest(s string) string { h := sha256.Sum256([]byte(s)); return hex.EncodeToString(h[:]) }
func cookie(value string, age int) *http.Cookie {
	return &http.Cookie{Name: cookieName, Value: value, Path: "/", Secure: true, HttpOnly: true, SameSite: http.SameSiteLaxMode, MaxAge: age}
}
func Issue(ctx context.Context, s *store.Store, w http.ResponseWriter, id string) error {
	var b [32]byte
	rand.Read(b[:])
	token := hex.EncodeToString(b[:])
	now := time.Now()
	if err := s.DeleteExpiredSessions(ctx, now); err != nil {
		return err
	}
	if err := s.CreateSession(ctx, digest(token), id, now.Add(lifetime)); err != nil {
		return err
	}
	http.SetCookie(w, cookie(token, int(lifetime.Seconds())))
	return nil
}
func SessionBinding(r *http.Request) string {
	c, e := r.Cookie(cookieName)
	if e != nil {
		return ""
	}
	return digest(c.Value)
}
func User(s *store.Store, r *http.Request) (string, error) {
	c, e := r.Cookie(cookieName)
	if e != nil || len(c.Value) != 64 {
		return "", store.ErrNotFound
	}
	return s.SessionUser(r.Context(), digest(c.Value), time.Now())
}
func Logout(s *store.Store, w http.ResponseWriter, r *http.Request) error {
	if c, e := r.Cookie(cookieName); e == nil {
		if e = s.DeleteSession(r.Context(), digest(c.Value)); e != nil {
			return e
		}
	}
	http.SetCookie(w, cookie("", -1))
	return nil
}
