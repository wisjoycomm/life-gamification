export function httpsLink(input: string): URL | null {
  const value = input.trim();
  if (!/^https:\/\/[^/]/i.test(value) || /[\s\x00-\x1f\x7f\\]/.test(value) || value.length > 2048) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname && !url.username && !url.password && url.href.length <= 2048 ? url : null;
  } catch { return null; }
}

export function inactiveDays(at: string, now = Date.now()) {
  return Math.max(0, Math.floor((now - Date.parse(at)) / 86_400_000));
}
