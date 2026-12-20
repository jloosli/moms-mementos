/**
 * Where to go after sign-in: the deep link the person was sent away from, if
 * it is a path inside this app, else `/`.
 */
export function safeReturnPath(from: string | undefined | null): string {
  if (!from || !from.startsWith("/") || from.startsWith("//") || from.startsWith("/\\")) return "/";
  if (from === "/login" || from.startsWith("/login?")) return "/";
  return from;
}
