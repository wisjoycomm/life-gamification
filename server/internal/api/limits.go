package api

import (
	"net"
	"net/http"
	"net/netip"
	"slices"
	"strings"
	"sync"
	"time"
)

// WithTrustedProxies names the reverse proxies (the web server included) whose X-Forwarded-For header is
// believed. Without it every player behind a proxy shares one rate limit. Anyone else can forge the header.
func WithTrustedProxies(proxies []netip.Prefix) Option {
	return func(a *server) { a.proxies = proxies }
}

// ParseProxies reads a comma-separated list of addresses and CIDR ranges.
func ParseProxies(list string) ([]netip.Prefix, error) {
	var out []netip.Prefix
	for part := range strings.SplitSeq(list, ",") {
		part = strings.TrimSpace(part)
		if part == "" {
			continue
		}
		if addr, e := netip.ParseAddr(part); e == nil {
			out = append(out, netip.PrefixFrom(addr, addr.BitLen()))
			continue
		}
		prefix, e := netip.ParsePrefix(part)
		if e != nil {
			return nil, e
		}
		out = append(out, prefix)
	}
	return out, nil
}

// clientIP walks X-Forwarded-For from the nearest hop and stops at the first address that is not a trusted
// proxy. Entries further left were written by that client, so they prove nothing.
func (a *server) clientIP(r *http.Request) string {
	host, _, _ := net.SplitHostPort(r.RemoteAddr)
	ip, e := netip.ParseAddr(host)
	if e != nil {
		return host
	}
	trusted := func(p netip.Prefix) bool { return p.Contains(ip) }
	ip = ip.Unmap()
	hops := strings.Split(strings.Join(r.Header.Values("X-Forwarded-For"), ","), ",")
	for i := len(hops) - 1; i >= 0 && slices.ContainsFunc(a.proxies, trusted); i-- {
		next, e := netip.ParseAddr(strings.TrimSpace(hops[i]))
		if e != nil {
			break
		}
		ip = next.Unmap()
	}
	return ip.String()
}

// ponytail: one server process; move windows to a shared store before horizontal scaling.
type windows struct {
	mu    sync.Mutex
	hits  map[string][]time.Time
	sweep time.Time
}

func (l *windows) allow(key string, n int, now time.Time) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	cut := now.Add(-time.Minute)
	if !now.Before(l.sweep) {
		for k, v := range l.hits {
			if !v[len(v)-1].After(cut) {
				delete(l.hits, k)
			}
		}
		l.sweep = now.Add(time.Minute)
	}
	v := l.hits[key]
	if len(v) == 0 && len(l.hits) >= 32768 {
		return false
	}
	i := slices.IndexFunc(v, func(t time.Time) bool { return t.After(cut) })
	if i < 0 {
		v = nil
	} else {
		v = v[i:]
	}
	if len(v) >= n {
		return false
	}
	l.hits[key] = append(v, now)
	return true
}
