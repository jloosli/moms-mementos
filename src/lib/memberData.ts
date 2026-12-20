import {
  collection,
  doc,
  getCountFromServer,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";
import { toRole, type Role } from "./estates";
import type { EstateRef } from "./estateRef";

/** The signed-in person's own membership of one Estate. */
export interface Membership {
  role: Role;
  /** Their Family Group, or null when ungrouped. */
  familyGroupId: string | null;
}

/** How many Interests the signed-in Member has in an Estate. */
export async function countMyInterests({ db, estateId }: EstateRef, uid: string): Promise<number> {
  const snap = await getCountFromServer(
    query(collection(db, "estates", estateId, "interests"), where("uid", "==", uid)),
  );
  return snap.data().count;
}

/**
 * Watches the person's own member record: their live role, or null once it
 * is gone (removed, or left in another tab). Returns the unsubscribe.
 */
export function watchMyMembership(
  { db, estateId }: EstateRef,
  uid: string,
  onChange: (membership: Membership | null) => void,
  onError: (err: Error) => void,
): () => void {
  return onSnapshot(
    doc(db, "estates", estateId, "members", uid),
    (snap) => {
      const data = snap.data();
      onChange(
        data
          ? {
              role: toRole(data.role),
              familyGroupId: typeof data.familyGroupId === "string" ? data.familyGroupId : null,
            }
          : null,
      );
    },
    onError,
  );
}
