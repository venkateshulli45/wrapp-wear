/** What every admin server action returns. Client-safe. */
export type ActionResult<T = void> = { ok: true; data: T } | { ok: false; error: string };
