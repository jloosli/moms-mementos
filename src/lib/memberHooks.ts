import { useEffect, useState } from "react";
import { collection, onSnapshot } from "firebase/firestore";
import { toRole } from "./estates";
import { db } from "./firebase";
import type { PendingInvite } from "./inviteData";
import type { MemberRecord } from "./members";

/**
 * Live member records and pending Invites of an Estate (Estate Admins only).
 * AdminLayout subscribes once and hands them to every admin area.
 */
export function useMembersAndInvites(estateId: string) {
  const [members, setMembers] = useState<MemberRecord[] | null>(null);
  const [invites, setInvites] = useState<PendingInvite[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onError = (err: Error) => setError(err.message);
    const stopMembers = onSnapshot(
      collection(db, "estates", estateId, "members"),
      (snap) =>
        setMembers(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              uid: d.id,
              displayName: String(data.displayName ?? ""),
              email: String(data.email ?? ""),
              role: toRole(data.role),
              familyGroupId: typeof data.familyGroupId === "string" ? data.familyGroupId : null,
            };
          }),
        ),
      onError,
    );
    const stopInvites = onSnapshot(
      collection(db, "estates", estateId, "invites"),
      (snap) =>
        setInvites(
          snap.docs.map((d) => ({
            email: d.id,
            role: toRole(d.data().role),
          })),
        ),
      onError,
    );
    return () => {
      stopMembers();
      stopInvites();
    };
  }, [estateId]);

  return {
    members: members ?? [],
    invites: invites ?? [],
    loading: members === null || invites === null,
    error,
  };
}
