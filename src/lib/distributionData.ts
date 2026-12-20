import { doc, runTransaction, updateDoc } from "firebase/firestore";
import { readDistribution, toggleRecipient, type Distribution } from "./distribution";
import type { EstateRef } from "./estateRef";

const itemRef = (store: EstateRef, itemId: string) => doc(store.db, "estates", store.estateId, "items", itemId);

function fields(d: Distribution) {
  return {
    distributionStatus: d.status,
    recipientFamilyGroupIds: d.status === "given" ? d.recipientFamilyGroupIds : [],
  };
}

/** Records an Item's Distribution (Estate Admins only; rules refuse anyone else). */
export async function setDistribution(store: EstateRef, itemId: string, d: Distribution): Promise<void> {
  await updateDoc(itemRef(store, itemId), fields(d));
}

/**
 * Ticks or unticks one Recipient Family Group, applied to the Item as it is
 * now (in a transaction), so two Estate Admins ticking at once don't undo each
 * other. No Recipients left means Undecided; any Recipient means Given.
 */
export async function setRecipient(store: EstateRef, itemId: string, groupId: string, ticked: boolean): Promise<void> {
  const ref = itemRef(store, itemId);
  await runTransaction(store.db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error("This Item no longer exists.");
    tx.update(ref, fields(toggleRecipient(readDistribution(snap.data()), groupId, ticked)));
  });
}
