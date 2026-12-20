import { useEffect, useMemo, useState } from "react";
import { collection, onSnapshot } from "firebase/firestore";
import { db } from "./firebase";
import type { PendingInvite } from "./inviteData";
import { interestCountsByUid, type MemberRecord } from "./members";

/** Live member records, pending Invites and Interest counts per Member of an Estate (Estate Admins only). */
export function useMembersAndInvites(estateId: string) {
  const [members, setMembers] = useState<MemberRecord[] | null>(null);
  const [invites, setInvites] = useState<PendingInvite[] | null>(null);
  const [interests, setInterests] = useState<{ uid: string }[] | null>(null);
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
              role: data.role === "estateAdmin" ? "estateAdmin" : "member",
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
            role: d.data().role === "estateAdmin" ? "estateAdmin" : "member",
          })),
        ),
      onError,
    );
    const stopInterests = onSnapshot(
      collection(db, "estates", estateId, "interests"),
      (snap) => setInterests(snap.docs.map((d) => ({ uid: String(d.data().uid ?? "") }))),
      onError,
    );
    return () => {
      stopMembers();
      stopInvites();
      stopInterests();
    };
  }, [estateId]);

  const interestCounts = useMemo(() => interestCountsByUid(interests ?? []), [interests]);
  return {
    members: members ?? [],
    invites: invites ?? [],
    interestCounts,
    loading: members === null || invites === null || interests === null,
    error,
  };
}
