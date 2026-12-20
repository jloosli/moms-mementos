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
