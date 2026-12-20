import {
  addDoc,
  collection,
  deleteField,
  doc,
  getCountFromServer,
  getDocs,
  query,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from "firebase/firestore";

/** Where one Estate's Family Groups live. Pass the app's shared db. */
export interface FamilyGroupStore {
  db: Firestore;
  estateId: string;
}

const groups = (store: FamilyGroupStore) => collection(store.db, "estates", store.estateId, "familyGroups");
const members = (store: FamilyGroupStore) => collection(store.db, "estates", store.estateId, "members");

const tidy = (name: string) => name.trim().replace(/\s+/g, " ");

/** The tidied name, or throws when it's blank or another group already has it (ignoring case and spaces). */
async function checkName(store: FamilyGroupStore, name: string, exceptId?: string): Promise<string> {
  const trimmed = tidy(name);
  if (!trimmed) throw new Error("A name is required.");
  const existing = await getDocs(groups(store));
  const clash = existing.docs.find(
    (d) => d.id !== exceptId && tidy(String(d.data().name ?? "")).toLowerCase() === trimmed.toLowerCase(),
  );
  if (clash) throw new Error(`"${clash.data().name}" is already a Family Group.`);
  return trimmed;
}

/** Creates a Family Group and returns its ID. */
export async function createFamilyGroup(store: FamilyGroupStore, name: string): Promise<string> {
  const created = await addDoc(groups(store), { name: await checkName(store, name) });
  return created.id;
}

/** Renames a group; Items and member records refer to it by ID, so the new name shows everywhere. */
export async function renameFamilyGroup(store: FamilyGroupStore, groupId: string, name: string): Promise<void> {
  await updateDoc(doc(groups(store), groupId), { name: await checkName(store, name, groupId) });
}

/**
 * Puts a Member in a Family Group, or in none (null). A Member is in at most
 * one group: it's the familyGroupId field on their member record.
 */
export async function setMemberFamilyGroup(store: FamilyGroupStore, uid: string, groupId: string | null): Promise<void> {
  await updateDoc(doc(members(store), uid), { familyGroupId: groupId ?? deleteField() });
}

/** "Recipient of 1 Item" / "Recipient of 3 Items". */
export function recipientOfMessage(count: number): string {
  return `Recipient of ${count} Item${count === 1 ? "" : "s"}`;
}

export class FamilyGroupIsRecipientError extends Error {
  readonly count: number;
  constructor(count: number) {
    super(recipientOfMessage(count));
    this.name = "FamilyGroupIsRecipientError";
    this.count = count;
  }
}

/** How many Items list the group among their Recipients. */
export async function countItemsReceivedBy(store: FamilyGroupStore, groupId: string): Promise<number> {
  const q = query(
    collection(store.db, "estates", store.estateId, "items"),
    where("recipientFamilyGroupIds", "array-contains", groupId),
  );
  return (await getCountFromServer(q)).data().count;
}

/**
 * Deletes a group that has received no Items (otherwise throws
 * FamilyGroupIsRecipientError). Its Members become ungrouped in the same write.
 */
export async function deleteFamilyGroup(store: FamilyGroupStore, groupId: string): Promise<void> {
  const received = await countItemsReceivedBy(store, groupId);
  if (received > 0) throw new FamilyGroupIsRecipientError(received);
  const inGroup = await getDocs(query(members(store), where("familyGroupId", "==", groupId)));
  const batch = writeBatch(store.db);
  for (const m of inGroup.docs) batch.update(m.ref, { familyGroupId: deleteField() });
  batch.delete(doc(groups(store), groupId));
  await batch.commit();
}
