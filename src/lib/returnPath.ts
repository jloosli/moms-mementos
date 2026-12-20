/**
 * Where to go after sign-in: the deep link the person was sent away from, if
 * it is a path inside this app, else `/`.
 */
export function safeReturnPath(from: string | undefined | null): string {
  if (!from || !from.startsWith("/") || from.startsWith("//") || from.startsWith("/\\")) return "/";
  if (from === "/login" || from.startsWith("/login?")) return "/";
  return from;
}

/**
 * Where an emailed sign-in link sends the person: back to the login page
 * (which completes the sign-in), with the deep link they started from.
 */
export function emailLinkContinueUrl(origin: string, from: string | undefined | null): string {
  const path = safeReturnPath(from);
  return path === "/" ? `${origin}/login` : `${origin}/login?from=${encodeURIComponent(path)}`;
}
