/**
 * The Estate Admin area's four areas, in navigation order. Each lives at
 * /e/:slug/admin/<key>; only the area goes in the URL.
 */
export type AdminArea = "items" | "members" | "distribution" | "settings";

export interface AdminAreaInfo {
  key: AdminArea;
  label: string;
  /** Shown on the phone tab bar. */
  icon: string;
}

export const ADMIN_AREAS: readonly AdminAreaInfo[] = [
  { key: "items", label: "Items", icon: "🏺" },
  { key: "members", label: "Members", icon: "👪" },
  { key: "distribution", label: "Distribution", icon: "🎁" },
  { key: "settings", label: "Settings", icon: "⚙️" },
];

/** The area a URL segment names, or null for anything else. */
export function parseAdminArea(segment: string | undefined): AdminArea | null {
  return ADMIN_AREAS.find((a) => a.key === segment)?.key ?? null;
}

/** Where the bare admin URL lands: Items while Interests are open, Distribution once closed. */
export function landingArea(interestsOpen: boolean): AdminArea {
  return interestsOpen ? "items" : "distribution";
}

export function adminAreaPath(slug: string, area: AdminArea): string {
  return `/e/${slug}/admin/${area}`;
}

/** One-line live summary under each area's name in the desktop sidebar. */
export type AdminSummaries = Partial<Record<AdminArea, string>>;

/** The counts behind the summaries; null while still loading. */
export interface AdminSummaryCounts {
  items: number | null;
  members: number | null;
  pendingInvites: number;
  interests: number | null;
  interestsOpen: boolean;
}

function count(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}

/** e.g. "312 Items", "14 Members · 2 pending", "88 Interests · closed". */
export function adminAreaSummaries(c: AdminSummaryCounts): AdminSummaries {
  const s: AdminSummaries = { settings: "Name, Categories, Locations" };
  if (c.items !== null) s.items = count(c.items, "Item");
  if (c.members !== null) {
    s.members = count(c.members, "Member") + (c.pendingInvites > 0 ? ` · ${c.pendingInvites} pending` : "");
  }
  if (c.interests !== null) {
    s.distribution = `${count(c.interests, "Interest")} · ${c.interestsOpen ? "open" : "closed"}`;
  }
  return s;
}
