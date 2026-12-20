export type Role = "member" | "estateAdmin";

/** An Estate the signed-in person is a Member of, with their role in it. */
export interface MyEstate {
  id: string;
  slug: string;
  name: string;
  role: Role;
  interestsOpen: boolean;
  welcomeNote: string;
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
