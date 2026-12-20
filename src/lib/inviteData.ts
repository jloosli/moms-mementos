import { deleteDoc, doc, serverTimestamp, setDoc } from "firebase/firestore";
import type { Role } from "./estates";
import { inviteEmailError, normalizeEmail } from "./invites";
import type { EstateRef } from "./estateRef";

/** A pending Invite as Estate Admins see it in the Members area. */
export interface PendingInvite {
  email: string;
  role: Role;
}

/**
 * Creates an Invite at estates/{estateId}/invites/{lower-cased email}. Rules
 * refuse anyone but that Estate's Estate Admins, and refuse overwriting an
 * existing Invite (revoke it first). Resolves the stored address.
 */
export async function createInvite(
  { db, estateId }: EstateRef,
  invite: { email: string; role: Role; invitedBy: string },
): Promise<string> {
  const email = normalizeEmail(invite.email);
  const problem = inviteEmailError(email);
  if (problem) throw new Error(problem);
  await setDoc(doc(db, "estates", estateId, "invites", email), {
    email,
    role: invite.role,
    invitedBy: invite.invitedBy,
    createdAt: serverTimestamp(),
  });
  return email;
}

/** Revokes a pending Invite; it no longer grants access. */
export async function revokeInvite({ db, estateId }: EstateRef, email: string): Promise<void> {
  await deleteDoc(doc(db, "estates", estateId, "invites", normalizeEmail(email)));
}
