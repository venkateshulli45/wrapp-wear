/** Only allow same-site relative redirects (blocks `//evil.com` and absolute URLs). */
export function safeRedirect(next: string | null | undefined, fallback = '/dashboard') {
  if (!next?.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return fallback;
  return next;
}
