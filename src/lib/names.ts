/** Display names by document ID, e.g. an Estate's Family Groups, Categories or Locations. */
export type NamesById = Record<string, string>;

/** The entries as {id, name}, sorted by name (case-insensitive), e.g. for a picker. */
export function byName(names: NamesById): { id: string; name: string }[] {
  return Object.entries(names)
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
}
