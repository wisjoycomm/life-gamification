// ponytail: 'unsafe-inline' for scripts/styles (Next inline hydration data). Upgrade to per-request nonces when the Vault/auth pages land.
/** `inPage`: for a <meta> tag, where browsers do not know frame-ancestors. */
export function buildCsp(inPage = false): string {
  const dev = process.env.NODE_ENV === "development";
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self'${dev ? " ws:" : ""}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "frame-src 'self'",
    ...(inPage ? [] : ["frame-ancestors 'none'"]),
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}
