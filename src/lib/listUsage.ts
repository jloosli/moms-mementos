type Usage = Record<string, number>;

/** How many Items use each Category and Location, by entry ID. */
export function listUsage(items: { categoryId: string | null; locationId: string | null }[]): {
  categories: Usage;
  locations: Usage;
} {
  const categories: Usage = {};
  const locations: Usage = {};
  for (const item of items) {
    if (item.categoryId) categories[item.categoryId] = (categories[item.categoryId] ?? 0) + 1;
    if (item.locationId) locations[item.locationId] = (locations[item.locationId] ?? 0) + 1;
  }
  return { categories, locations };
}
