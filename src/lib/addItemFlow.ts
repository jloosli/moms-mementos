/**
 * The Add Item flow at /e/:slug/admin/items/new (spec #49 section 4): one
 * Item at a time, photo first, saved at once. The session (the Items added so
 * far and the sticky Location/Category) is kept in the browser history entry,
 * so a refresh stays in the flow without a draft concept.
 */

import { adminAreaPath, parseAdminArea } from "./adminAreas";

export function addItemPath(slug: string): string {
  return `${adminAreaPath(slug, "items")}/new`;
}

/**
 * Whether the phone-only floating "+" (opening the Add Item flow) shows at
 * `pathname`: on each of the four admin areas, not inside the flow itself.
 */
export function showsAddItemButton(slug: string, pathname: string): boolean {
  const prefix = `/e/${slug}/admin/`;
  if (!pathname.startsWith(prefix)) return false;
  const rest = pathname.slice(prefix.length).replace(/\/$/, "");
  return parseAdminArea(rest) !== null;
}

/**
 * Where Save & done, Cancel and Back go: back to where the flow was opened
 * from, or Items when there is no earlier entry in this app's history (opened
 * from the URL directly). `historyIndex` is React Router's `window.history.state.idx`,
 * which survives a refresh and replace-navigations.
 */
export function leaveAddItem(slug: string, historyIndex: unknown): { back: true } | { back: false; to: string } {
  if (typeof historyIndex === "number" && historyIndex > 0) return { back: true };
  return { back: false, to: adminAreaPath(slug, "items") };
}

export interface AddedItem {
  id: string;
  number: number;
  title: string;
}

export interface StickyPicks {
  categoryId: string | null;
  locationId: string | null;
}

export interface AddItemSession {
  /** The Items added this session, oldest first. */
  added: AddedItem[];
  /** The next Item starts with the last Item's Location and Category. */
  sticky: StickyPicks;
}

export const emptySession: AddItemSession = { added: [], sticky: { categoryId: null, locationId: null } };

/** The session after an Item was saved. */
export function afterSave(session: AddItemSession, saved: AddedItem & StickyPicks): AddItemSession {
  return {
    added: [...session.added, { id: saved.id, number: saved.number, title: saved.title }],
    sticky: { categoryId: saved.categoryId, locationId: saved.locationId },
  };
}

const isIdOrNull = (v: unknown) => v === null || typeof v === "string";
const isAdded = (v: unknown): v is AddedItem => {
  const a = v as AddedItem | null;
  return !!a && typeof a.id === "string" && typeof a.number === "number" && typeof a.title === "string";
};

/** The history-entry state that keeps `session` (merge it into any other state). */
export function sessionState(session: AddItemSession): { addItem: AddItemSession } {
  return { addItem: session };
}

/** The session kept in a history entry's state; empty when there is none or it doesn't look right. */
export function readSession(state: unknown): AddItemSession {
  const s = (state as { addItem?: Partial<AddItemSession> } | null)?.addItem;
  if (!s || !Array.isArray(s.added) || !s.added.every(isAdded)) return emptySession;
  const sticky = s.sticky;
  if (!sticky || !isIdOrNull(sticky.categoryId) || !isIdOrNull(sticky.locationId)) return emptySession;
  return {
    added: s.added.map(({ id, number, title }) => ({ id, number, title })),
    sticky: { categoryId: sticky.categoryId, locationId: sticky.locationId },
  };
}
