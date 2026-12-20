const KEY = "moms-mementos:lastEstateSlug";

export function getLastEstateSlug(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function setLastEstateSlug(slug: string): void {
  try {
    localStorage.setItem(KEY, slug);
  } catch {
    // Private browsing or storage disabled: the picker is the fallback.
  }
}
