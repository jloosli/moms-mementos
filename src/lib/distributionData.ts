import { doc, updateDoc, type Firestore } from "firebase/firestore";
import type { Distribution } from "./distribution";

/** Where one Estate's Items live, for Distribution writes. Pass the app's shared db. */
export interface DistributionStore {
  db: Firestore;
  estateId: string;
}

/** Records an Item's Distribution (Estate Admins only; rules refuse anyone else). */
export async function setDistribution(store: DistributionStore, itemId: string, d: Distribution): Promise<void> {
  await updateDoc(doc(store.db, "estates", store.estateId, "items", itemId), {
    distributionStatus: d.status,
    recipientFamilyGroupIds: d.status === "given" ? d.recipientFamilyGroupIds : [],
  });
}
