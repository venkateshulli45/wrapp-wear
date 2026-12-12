const BASE = 'http://same-site.invalid';

/**
 * Only allow same-site relative redirects. Blocks absolute URLs, `//evil.com`, backslashes, and
 * control characters (browsers drop tabs and newlines, so `/\t/evil.com` would become `//evil.com`).
 */
export function safeRedirect(next: string | null | undefined, fallback = '/dashboard') {
  // biome-ignore lint/suspicious/noControlCharactersInRegex: rejecting control characters is the point.
  if (!next?.startsWith('/') || next.startsWith('//') || /[\\\u0000-\u001f\u007f]/.test(next)) return fallback;
  const url = new URL(next, BASE);
  if (url.origin !== BASE) return fallback;
  return `${url.pathname}${url.search}${url.hash}`;
}
