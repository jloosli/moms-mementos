import { doc, updateDoc } from "firebase/firestore";
import type { Distribution } from "./distribution";
import type { EstateRef } from "./estateRef";

/** Records an Item's Distribution (Estate Admins only; rules refuse anyone else). */
export async function setDistribution(store: EstateRef, itemId: string, d: Distribution): Promise<void> {
  await updateDoc(doc(store.db, "estates", store.estateId, "items", itemId), {
    distributionStatus: d.status,
    recipientFamilyGroupIds: d.status === "given" ? d.recipientFamilyGroupIds : [],
  });
}
