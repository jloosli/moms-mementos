/**
 * Pure helpers shared by the Operator scripts (create-estate, update-estate).
 */

/** Why a slug is unusable, or null when its format is fine. Uniqueness is checked separately. */
export function slugError(slug: string): string | null {
  if (!slug) return "Slug is empty.";
  if (!/^[a-z0-9-]+$/.test(slug)) {
    return `Slug "${slug}" may use only lowercase letters, digits and hyphens.`;
  }
  if (slug.startsWith("-") || slug.endsWith("-") || slug.includes("--")) {
    return `Slug "${slug}" can't start or end with a hyphen, or have two in a row.`;
  }
  return null;
}

export const DEFAULT_APP_URL = "https://moms-mementos.web.app";

/** The message the Operator sends to a new Estate Admin. */
export function inviteMessage(opts: { estateName: string; slug: string; appUrl?: string }): string {
  const appUrl = (opts.appUrl ?? DEFAULT_APP_URL).replace(/\/+$/, "");
  return [
    `You've been invited to help run "${opts.estateName}" on Mom's Mementos as an Estate Admin.`,
    "",
    `Sign in with this email address (Google or an emailed sign-in link) at ${appUrl}/e/${opts.slug}`,
  ].join("\n");
}
