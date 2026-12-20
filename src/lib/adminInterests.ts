import type { EstateLists } from "./gallery";

export interface AdminItem {
  id: string;
  number: number;
  title: string;
  categoryId: string | null;
  locationId: string | null;
}

/** An Interest as stored at estates/{id}/interests/{uid}_{itemId}. */
export interface InterestRecord {
  itemId: string;
  uid: string;
  email: string;
  displayName: string;
}

export function groupInterestsByItem(interests: InterestRecord[]): Map<string, InterestRecord[]> {
  const byItem = new Map<string, InterestRecord[]>();
  for (const interest of interests) {
    const list = byItem.get(interest.itemId) ?? [];
    list.push(interest);
    byItem.set(interest.itemId, list);
  }
  return byItem;
}

export function memberLabel(interest: InterestRecord): string {
  return interest.displayName ? `${interest.displayName} (${interest.email})` : interest.email;
}

/** The admin page's Interests CSV: one row per Item, in the order given. */
export function interestsCsv(items: AdminItem[], interests: InterestRecord[], lists: EstateLists): string {
  const byItem = groupInterestsByItem(interests);
  const rows = [["Item number", "Title", "Category", "Location", "Interested Members", "Count"]];
  for (const item of items) {
    const members = byItem.get(item.id) ?? [];
    rows.push([
      String(item.number),
      item.title,
      (item.categoryId && lists.categories[item.categoryId]) || "",
      (item.locationId && lists.locations[item.locationId]) || "",
      members.map(memberLabel).join("; "),
      String(members.length),
    ]);
  }
  return rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");
}
