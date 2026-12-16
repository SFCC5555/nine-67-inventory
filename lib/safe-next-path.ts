// Where to send the user after sign-in. Only internal /ops paths are allowed (prevents open redirects
// like /login?next=https://evil.example).

export const DEFAULT_AFTER_LOGIN = "/ops";

export function safeNextPath(next: unknown): string {
  if (typeof next !== "string" || next.length > 300) return DEFAULT_AFTER_LOGIN;
  // Must be a same-site absolute path under /ops; "//host" and "/\host" are protocol-relative tricks.
  if (!/^\/ops(?:[/?#]|$)/.test(next) || next.startsWith("//") || next.includes("\\")) return DEFAULT_AFTER_LOGIN;
  return next;
}
