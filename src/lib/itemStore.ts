import { db, storage } from "./firebase";
import type { ItemStore } from "./itemAdmin";

/** The app's ItemStore for one Estate (shared db and storage). */
export function itemStore(estateId: string): ItemStore {
  return { db, storage, estateId };
}
