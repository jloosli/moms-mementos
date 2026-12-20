import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentReference,
} from "firebase/firestore";
import { deleteObject, getDownloadURL, ref, uploadBytes, type FirebaseStorage } from "firebase/storage";
import type { Photo } from "./gallery";
import type { EstateRef } from "./estateRef";

/** Where one Estate's Items live. Pass the app's shared db and storage. */
export interface ItemStore extends EstateRef {
  storage: FirebaseStorage;
}

/** A photo in the Item form: one already saved, or a new (resized) image to upload. */
export type PhotoDraft = { photo: Photo } | { blob: Blob };

export interface ItemDraft {
  title: string;
  description: string;
  categoryId: string | null;
  locationId: string | null;
  /** In display order; the first is the card image. */
  photos: PhotoDraft[];
}

function newId(): string {
  return crypto.randomUUID();
}

async function uploadPhoto(store: ItemStore, itemId: string, blob: Blob): Promise<Photo> {
  const path = `estates/${store.estateId}/items/${itemId}/${newId()}`;
  const objectRef = ref(store.storage, path);
  await uploadBytes(objectRef, blob, { contentType: blob.type || "image/jpeg" });
  try {
    return { path, url: await getDownloadURL(objectRef) };
  } catch (err) {
    await deletePhotos(store, [{ path, url: "" }]).catch(() => {});
    throw err;
  }
}

/**
 * Uploads the new photos (in parallel) and returns the full ordered list, plus
 * what was uploaded. Waits for every upload to settle: if any fails, the ones
 * that succeeded are deleted again before the error is rethrown.
 */
async function resolvePhotos(store: ItemStore, itemId: string, drafts: PhotoDraft[]) {
  const settled = await Promise.allSettled(
    drafts.map(async (d) => ("photo" in d ? { photo: d.photo, isNew: false } : { photo: await uploadPhoto(store, itemId, d.blob), isNew: true }))
  );
  const uploaded = settled.flatMap((s) => (s.status === "fulfilled" && s.value.isNew ? [s.value.photo] : []));
  const failed = settled.find((s): s is PromiseRejectedResult => s.status === "rejected");
  if (failed) {
    await deletePhotos(store, uploaded).catch(() => {});
    throw failed.reason;
  }
  const photos = settled.map((s) => (s as PromiseFulfilledResult<{ photo: Photo }>).value.photo);
  return { photos, uploaded };
}

/** Deletes Storage objects, ignoring ones that are already gone. */
export async function deletePhotos(store: ItemStore, photos: Photo[]): Promise<void> {
  await Promise.all(
    photos.map((p) =>
      deleteObject(ref(store.storage, p.path)).catch((err: { code?: string }) => {
        if (err?.code !== "storage/object-not-found") throw err;
      })
    )
  );
}

function itemFields(draft: ItemDraft, photos: Photo[]) {
  const title = draft.title.trim();
  if (!title) throw new Error("An Item needs a title.");
  return {
    title,
    description: draft.description.trim(),
    categoryId: draft.categoryId || null,
    locationId: draft.locationId || null,
    photos,
  };
}

/**
 * Creates an Item. Its number comes from the Estate's counter, bumped in the
 * same transaction, so numbers are never reused.
 */
export async function createItem(store: ItemStore, draft: ItemDraft): Promise<{ id: string; number: number }> {
  const [created] = await createItems(store, [draft]);
  return created;
}

/** A transaction takes at most 500 writes: the counter bump plus the Items. */
export const MAX_BATCH_ITEMS = 499;

/**
 * Creates several Items together (batch add): one transaction bumps the
 * Estate's counter by drafts.length and numbers the Items consecutively in
 * the order given. Every draft needs a title, or nothing is saved. Photos
 * are uploaded first and deleted again if the transaction fails.
 */
export async function createItems(store: ItemStore, drafts: ItemDraft[]): Promise<{ id: string; number: number }[]> {
  if (drafts.length === 0) return [];
  if (drafts.some((d) => !d.title.trim())) throw new Error("Every Item needs a title.");
  if (drafts.length > MAX_BATCH_ITEMS) throw new Error(`Add at most ${MAX_BATCH_ITEMS} Items at a time.`);
  const estateRef = doc(store.db, "estates", store.estateId);
  const itemRefs = drafts.map(() => doc(collection(store.db, "estates", store.estateId, "items")));
  const settled = await Promise.allSettled(drafts.map((d, i) => resolvePhotos(store, itemRefs[i].id, d.photos)));
  const resolved = settled.flatMap((s) => (s.status === "fulfilled" ? [s.value] : []));
  const uploaded = resolved.flatMap((r) => r.uploaded);
  try {
    const failed = settled.find((s): s is PromiseRejectedResult => s.status === "rejected");
    if (failed) throw failed.reason;
    const first = await runTransaction(store.db, async (tx) => {
      const estate = await tx.get(estateRef);
      const start = (Number(estate.data()?.itemCounter) || 0) + 1;
      tx.update(estateRef, { itemCounter: start + drafts.length - 1 });
      drafts.forEach((draft, i) => {
        tx.set(itemRefs[i], {
          number: start + i,
          ...itemFields(draft, resolved[i].photos),
          createdAt: serverTimestamp(),
          distributionStatus: "undecided",
          recipientFamilyGroupIds: [],
        });
      });
      return start;
    });
    return itemRefs.map((r, i) => ({ id: r.id, number: first + i }));
  } catch (err) {
    await deletePhotos(store, uploaded).catch(() => {});
    throw err;
  }
}

/** Another Estate Admin changed the Item's photos after this form was opened. */
export class ItemPhotosChangedError extends Error {
  constructor() {
    super("Someone else changed this Item's photos. Close it and open it again to see their changes.");
    this.name = "ItemPhotosChangedError";
  }
}

/** The Item was deleted (by another Estate Admin) while it was being edited. */
export class ItemDeletedError extends Error {
  constructor() {
    super("This Item has been deleted.");
    this.name = "ItemDeletedError";
  }
}

const samePhotos = (a: Photo[], b: Photo[]) => a.length === b.length && a.every((p, i) => p.path === b[i].path);

/**
 * Saves an edited Item: uploads new photos, writes the fields and the new
 * photo order, then deletes photos the form removed (from `previousPhotos`),
 * best-effort.
 * The write is a transaction that refuses (ItemPhotosChangedError) when the
 * saved photos match neither `previousPhotos` nor the photos being saved, so
 * a save from a stale form can't bring back a photo another Estate Admin
 * deleted.
 */
export async function updateItem(
  store: ItemStore,
  itemId: string,
  draft: ItemDraft,
  previousPhotos: Photo[]
): Promise<void> {
  if (!draft.title.trim()) throw new Error("An Item needs a title.");
  const { photos, uploaded } = await resolvePhotos(store, itemId, draft.photos);
  try {
    const itemRef = doc(store.db, "estates", store.estateId, "items", itemId);
    await runTransaction(store.db, async (tx) => {
      const current = await tx.get(itemRef);
      if (!current.exists()) throw new ItemDeletedError();
      const saved = (current.data()?.photos as Photo[] | undefined) ?? [];
      // Already showing this save's photos (its own commit, retried after a
      // lost reply, or the same change by someone else) isn't a conflict.
      if (!samePhotos(saved, previousPhotos) && !samePhotos(saved, photos)) {
        throw new ItemPhotosChangedError();
      }
      tx.update(itemRef, itemFields(draft, photos));
    });
  } catch (err) {
    // An attempt may have committed before a later one failed (a lost
    // reply, then a retry), so only delete uploads the Item doesn't use.
    await deletePhotos(store, await unusedBy(store, itemId, uploaded)).catch(() => {});
    throw err;
  }
  // The save has committed; a failed cleanup only leaves an unused object
  // behind, so it mustn't report the save as failed (a retry would then
  // look like someone else's change).
  const kept = new Set(photos.map((p) => p.path));
  await deletePhotos(store, previousPhotos.filter((p) => !kept.has(p.path))).catch((err) =>
    console.warn("Saved the Item, but couldn't delete its removed photos", err),
  );
}

/** The photos the Item, as saved now, doesn't use; none if it can't be read. */
async function unusedBy(store: ItemStore, itemId: string, photos: Photo[]): Promise<Photo[]> {
  try {
    const saved = (await getDoc(doc(store.db, "estates", store.estateId, "items", itemId))).data()?.photos as Photo[] | undefined;
    const used = new Set((saved ?? []).map((p) => p.path));
    return photos.filter((p) => !used.has(p.path));
  } catch {
    return [];
  }
}

function interestsOf(store: ItemStore, itemId: string) {
  return query(collection(store.db, "estates", store.estateId, "interests"), where("itemId", "==", itemId));
}

/** How many Interests an Item has, for the delete confirmation. */
export async function countItemInterests(store: ItemStore, itemId: string): Promise<number> {
  return (await getCountFromServer(interestsOf(store, itemId))).data().count;
}

const BATCH_LIMIT = 500;

/**
 * Permanently deletes an Item, its Interests and its photos. The Item and
 * the first Interests go in one batch; rules let Estate Admins delete
 * Interests whose Item is gone, so any beyond one batch follow, and so do
 * any a Member added between the query and the delete.
 */
export async function deleteItem(store: ItemStore, item: { id: string; photos: Photo[] }): Promise<void> {
  const interests = (await getDocs(interestsOf(store, item.id))).docs.map((d) => d.ref);
  const first = writeBatch(store.db);
  first.delete(doc(store.db, "estates", store.estateId, "items", item.id));
  for (const r of interests.slice(0, BATCH_LIMIT - 1)) first.delete(r);
  await first.commit();
  await deleteRefs(store, interests.slice(BATCH_LIMIT - 1));
  // Rules refuse new Interests once the Item is gone, so one more pass catches any late ones.
  await deleteRefs(store, (await getDocs(interestsOf(store, item.id))).docs.map((d) => d.ref));
  await deletePhotos(store, item.photos);
}

async function deleteRefs(store: ItemStore, refs: DocumentReference[]): Promise<void> {
  for (let i = 0; i < refs.length; i += BATCH_LIMIT) {
    const batch = writeBatch(store.db);
    for (const r of refs.slice(i, i + BATCH_LIMIT)) batch.delete(r);
    await batch.commit();
  }
}

export type ListName = "categories" | "locations";
const itemField: Record<ListName, "categoryId" | "locationId"> = {
  categories: "categoryId",
  locations: "locationId",
};

/** "Used by 1 Item" / "Used by 3 Items". */
export function usedByMessage(count: number): string {
  return `Used by ${count} Item${count === 1 ? "" : "s"}`;
}

export class ListEntryInUseError extends Error {
  readonly count: number;
  constructor(count: number) {
    super(usedByMessage(count));
    this.count = count;
  }
}

const normalise = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();

async function checkName(store: ItemStore, list: ListName, name: string, exceptId?: string): Promise<string> {
  const trimmed = name.trim().replace(/\s+/g, " ");
  if (!trimmed) throw new Error("A name is required.");
  const entries = await getDocs(collection(store.db, "estates", store.estateId, list));
  const clash = entries.docs.find((d) => d.id !== exceptId && normalise(String(d.data().name ?? "")) === normalise(trimmed));
  if (clash) throw new Error(`"${clash.data().name}" is already in the list.`);
  return trimmed;
}

/** Adds a Category or Location and returns its ID. */
export async function addListEntry(store: ItemStore, list: ListName, name: string): Promise<string> {
  const trimmed = await checkName(store, list, name);
  const created = await addDoc(collection(store.db, "estates", store.estateId, list), { name: trimmed });
  return created.id;
}

/** Renames an entry; Items refer to it by ID, so the new name shows everywhere. */
export async function renameListEntry(store: ItemStore, list: ListName, id: string, name: string): Promise<void> {
  const trimmed = await checkName(store, list, name, id);
  await updateDoc(doc(store.db, "estates", store.estateId, list, id), { name: trimmed });
}

/** How many Items use an entry. */
export async function countItemsUsing(store: ItemStore, list: ListName, id: string): Promise<number> {
  const q = query(collection(store.db, "estates", store.estateId, "items"), where(itemField[list], "==", id));
  return (await getCountFromServer(q)).data().count;
}

/** Removes an entry, unless an Item still uses it (throws ListEntryInUseError). */
export async function removeListEntry(store: ItemStore, list: ListName, id: string): Promise<void> {
  const count = await countItemsUsing(store, list, id);
  if (count > 0) throw new ListEntryInUseError(count);
  await deleteDoc(doc(store.db, "estates", store.estateId, list, id));
}
