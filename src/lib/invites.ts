import type { Role } from "./estates";

/** Invites are keyed by the lower-cased address; sign-in emails are compared the same way. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Why an address can't be invited, or null when it looks fine. Expects a normalized address. */
export function inviteEmailError(email: string): string | null {
  if (!email) return "Enter an email address.";
  // Also keeps "/" out, since the address is the Invite's document ID.
  if (!/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(email)) return `"${email}" isn't a valid email address.`;
  return null;
}

export const DEFAULT_APP_URL = "https://moms-mementos.web.app";

/** The pre-filled subject and message an Estate Admin sends with a new Invite. */
export function inviteMessage(opts: {
  estateName: string;
  slug: string;
  email: string;
  role: Role;
  appUrl?: string;
}): { subject: string; body: string } {
  const appUrl = (opts.appUrl ?? DEFAULT_APP_URL).replace(/\/+$/, "");
  const intro =
    opts.role === "estateAdmin"
      ? `You've been invited to help run "${opts.estateName}" on Mom's Mementos as an Estate Admin.`
      : `You've been invited to "${opts.estateName}" on Mom's Mementos, where you can browse the Items and say which ones they'd like.`;
  return {
    subject: `You're invited to ${opts.estateName} on Mom's Mementos`,
    body: [
      intro,
      "",
      `Sign in with ${opts.email} (Google or an emailed sign-in link) at ${appUrl}/e/${opts.slug}`,
    ].join("\n"),
  };
}

/**
 * A mailto: link with the address, subject and body filled in (line breaks as
 * CRLF, per RFC 6068). The address is percent-encoded on each side of its last @.
 */
export function mailtoHref(opts: { email: string; subject: string; body: string }): string {
  const enc = (s: string) => encodeURIComponent(s.replace(/\r?\n/g, "\r\n"));
  const at = opts.email.lastIndexOf("@");
  const to = at < 0 ? enc(opts.email) : `${enc(opts.email.slice(0, at))}@${enc(opts.email.slice(at + 1))}`;
  return `mailto:${to}?subject=${enc(opts.subject)}&body=${enc(opts.body)}`;
}
