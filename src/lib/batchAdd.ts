/**
 * Batch add: the Estate Admin picks many photos and gets one row per photo.
 * Rows can be merged so one Item gets several photos. Nothing saves until
 * every row has a title; then the rows become Items, numbered in row order.
 *
 * Pure state helpers; P is whatever the UI keeps per photo.
 */
export interface BatchRow<P> {
  key: string;
  photos: P[];
  title: string;
  categoryId: string | null;
  locationId: string | null;
}

export type SharedField = "categoryId" | "locationId";

export interface BatchState<P> {
  rows: BatchRow<P>[];
  /**
   * "Same for all" picks. A field absent (undefined) means each row's own
   * pick is used; a string or null (None) applies to every row.
   */
  shared: Partial<Record<SharedField, string | null>>;
}

/** Sets or (with undefined) clears a "same for all" pick. */
export function setShared<P>(state: BatchState<P>, field: SharedField, value: string | null | undefined): BatchState<P> {
  const shared = { ...state.shared };
  if (value === undefined) delete shared[field];
  else shared[field] = value;
  return { ...state, shared };
}

/** One row per photo, in the order picked. */
export function rowsFromPhotos<P>(photos: P[], newKey: () => string): BatchRow<P>[] {
  return photos.map((photo) => ({ key: newKey(), photos: [photo], title: "", categoryId: null, locationId: null }));
}

/** Moves every photo of row `fromKey` to the end of row `intoKey` and drops row `fromKey`. */
export function mergeRows<P>(state: BatchState<P>, fromKey: string, intoKey: string): BatchState<P> {
  const from = state.rows.find((r) => r.key === fromKey);
  if (!from || fromKey === intoKey || !state.rows.some((r) => r.key === intoKey)) return state;
  return {
    ...state,
    rows: state.rows
      .filter((r) => r.key !== fromKey)
      .map((r) => (r.key === intoKey ? { ...r, photos: [...r.photos, ...from.photos] } : r)),
  };
}

export function setRow<P>(
  state: BatchState<P>,
  key: string,
  patch: Partial<Pick<BatchRow<P>, "title" | "categoryId" | "locationId" | "photos">>
): BatchState<P> {
  return { ...state, rows: state.rows.map((r) => (r.key === key ? { ...r, ...patch } : r)) };
}

/** True once there is at least one row and every row has a title. */
export function canSave<P>(state: BatchState<P>): boolean {
  return state.rows.length > 0 && state.rows.every((r) => r.title.trim() !== "");
}

/** The Items to create, in row order. */
export function batchDrafts<P>(state: BatchState<P>) {
  return state.rows.map((r) => ({
    title: r.title.trim(),
    description: "",
    categoryId: state.shared.categoryId !== undefined ? state.shared.categoryId : r.categoryId,
    locationId: state.shared.locationId !== undefined ? state.shared.locationId : r.locationId,
    photos: r.photos,
  }));
}
