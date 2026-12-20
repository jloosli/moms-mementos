export type Role = "member" | "estateAdmin";

/** A stored role value as a Role: anything but "estateAdmin" counts as a Member. */
export function toRole(value: unknown): Role {
  return value === "estateAdmin" ? "estateAdmin" : "member";
}

/** An Estate the signed-in person is a Member of, with their role in it. */
export interface MyEstate {
  id: string;
  slug: string;
  name: string;
  role: Role;
  interestsOpen: boolean;
  welcomeNote: string;
  /** The person's own Family Group here, once their member record is watched (null: ungrouped). */
  familyGroupId?: string | null;
}

export type Landing =
  | { kind: "none" }
  | { kind: "estate"; slug: string }
  | { kind: "picker" };

/** Where `/` sends a signed-in person. */
export function chooseLanding(estates: MyEstate[], lastUsedSlug: string | null): Landing {
  if (estates.length === 0) return { kind: "none" };
  if (estates.length === 1) return { kind: "estate", slug: estates[0].slug };
  if (lastUsedSlug && estates.some((e) => e.slug === lastUsedSlug)) {
    return { kind: "estate", slug: lastUsedSlug };
  }
  return { kind: "picker" };
}

/**
 * Resolves a URL slug from the person's own Estates. null means the Estate
 * doesn't exist or they have no access; the two are deliberately the same.
 */
export function resolveEstate(estates: MyEstate[], slug: string): MyEstate | null {
  return estates.find((e) => e.slug === slug) ?? null;
}

/**
 * The person's Estates with the current one replaced by its live copy, so a
 * rename shows in the header dropdown at once. Sorted by name.
 */
export function withLiveEstate(estates: MyEstate[], current: MyEstate | undefined): MyEstate[] {
  if (!current) return estates;
  return estates
    .map((e) => (e.id === current.id ? current : e))
    .sort((a, b) => a.name.localeCompare(b.name));
}
