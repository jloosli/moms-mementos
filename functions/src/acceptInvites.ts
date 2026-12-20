import type { DocumentReference, Firestore } from "firebase-admin/firestore";

/** The signed-in person calling acceptInvites, from their ID token. */
export interface Caller {
  uid: string;
  email?: string;
  emailVerified?: boolean;
  displayName?: string;
}

/**
 * Turns every Invite for the caller's verified, lower-cased email (across all
 * Estates) into a member record, and deletes those Invites, in one
 * transaction. An existing membership keeps its role. Resolves the IDs of
 * the Estates newly joined. Safe to call after every sign-in.
 */
export async function acceptInvites(db: Firestore, caller: Caller): Promise<{ joined: string[] }> {
  if (!caller.email || !caller.emailVerified) return { joined: [] };
  const email = caller.email.trim().toLowerCase();

  return db.runTransaction(async (tx) => {
    const invites = await tx.get(db.collectionGroup("invites").where("email", "==", email));
    const plans: { invite: DocumentReference; member: DocumentReference; role: string; join: boolean }[] = [];
    for (const invite of invites.docs) {
      const estate = invite.ref.parent.parent;
      if (!estate || estate.parent.id !== "estates") continue;
      const member = estate.collection("members").doc(caller.uid);
      const [estateSnap, memberSnap] = await Promise.all([tx.get(estate), tx.get(member)]);
      const role = invite.get("role") === "estateAdmin" ? "estateAdmin" : "member";
      plans.push({ invite: invite.ref, member, role, join: estateSnap.exists && !memberSnap.exists });
    }
    for (const p of plans) {
      if (p.join) {
        tx.create(p.member, {
          uid: caller.uid,
          role: p.role,
          email,
          displayName: caller.displayName ?? "",
        });
      }
      tx.delete(p.invite);
    }
    return { joined: plans.filter((p) => p.join).map((p) => p.member.parent.parent!.id) };
  });
}
