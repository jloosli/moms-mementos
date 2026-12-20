import type { Distribution } from "./distribution";

export interface Photo {
  path: string;
  url: string;
}

/** An Item as the gallery shows it. */
export interface GalleryItem {
  id: string;
  number: number;
  title: string;
  description: string;
  photos: Photo[];
  categoryId: string | null;
  locationId: string | null;
  createdAtMs: number;
  distribution: Distribution;
}

export type GallerySort = "title-asc" | "title-desc" | "category" | "location" | "newest";

export interface GalleryView {
  search: string;
  categoryId: string;
  locationId: string;
  sort: GallerySort;
  onlyMine: boolean;
  /** Only Items given (or shared) to the Member's own Family Group. */
  givenToMyGroup: boolean;
}

/** The Estate's Category and Location lists, as id -> name. */
export interface EstateLists {
  categories: Record<string, string>;
  locations: Record<string, string>;
}

/** True when `search` matches the Item's title or its Item number ("12" or "#12"). */
export function matchesSearch(item: { title: string; number: number }, search: string): boolean {
  const q = search.trim().toLowerCase();
  if (!q) return true;
  const asNumber = q.replace(/^#/, "");
  if (/^\d+$/.test(asNumber) && Number(asNumber) === item.number) return true;
  return item.title.toLowerCase().includes(q);
}

function isGivenTo(item: GalleryItem, groupId: string | null): boolean {
  return groupId !== null && item.distribution.status === "given" && item.distribution.recipientFamilyGroupIds.includes(groupId);
}

function byName(a: string | undefined, b: string | undefined): number {
  if (a === b) return 0;
  if (a === undefined) return 1;
  if (b === undefined) return -1;
  return a.localeCompare(b);
}

export function filterAndSortItems(
  items: GalleryItem[],
  view: GalleryView,
  lists: EstateLists,
  interestedItemIds: Set<string>,
  myFamilyGroupId: string | null = null,
): GalleryItem[] {
  const categoryName = (i: GalleryItem) => (i.categoryId ? lists.categories[i.categoryId] : undefined);
  const locationName = (i: GalleryItem) => (i.locationId ? lists.locations[i.locationId] : undefined);
  const byTitle = (a: GalleryItem, b: GalleryItem) => a.title.localeCompare(b.title);

  const result = items.filter(
    (i) =>
      matchesSearch(i, view.search) &&
      (!view.categoryId || i.categoryId === view.categoryId) &&
      (!view.locationId || i.locationId === view.locationId) &&
      (!view.onlyMine || interestedItemIds.has(i.id)) &&
      (!view.givenToMyGroup || isGivenTo(i, myFamilyGroupId)),
  );

  return result.sort((a, b) => {
    switch (view.sort) {
      case "title-desc":
        return b.title.localeCompare(a.title);
      case "category":
        return byName(categoryName(a), categoryName(b)) || byTitle(a, b);
      case "location":
        return byName(locationName(a), locationName(b)) || byTitle(a, b);
      case "newest":
        return b.createdAtMs - a.createdAtMs || b.number - a.number;
      default:
        return byTitle(a, b);
    }
  });
}
