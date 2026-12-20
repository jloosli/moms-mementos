import { matchesSearch, type GalleryItem } from "./gallery";

export interface AdminItemsView {
  search: string;
  /** "" for all Categories. */
  categoryId: string;
}

/**
 * The Items area's list: Items matching the search and Category filter, by
 * Interest count (highest first), then Item number. The desktop table and the
 * phone list both show this, so they always agree.
 */
export function filterAdminItems(
  items: GalleryItem[],
  view: AdminItemsView,
  interestCount: (itemId: string) => number
): GalleryItem[] {
  return items
    .filter((item) => (!view.categoryId || item.categoryId === view.categoryId) && matchesSearch(item, view.search))
    .sort((a, b) => interestCount(b.id) - interestCount(a.id) || a.number - b.number);
}
