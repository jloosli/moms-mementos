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
