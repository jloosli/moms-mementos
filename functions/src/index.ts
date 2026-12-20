// Cloud Functions for Mom's Mementos. The Airtable sync was retired with
// multi-tenant Estates (#24); Estate membership functions live here.
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { acceptInvites as acceptInvitesFor } from "./acceptInvites";
import { db } from "./db";
import {
  MemberManagementError,
  changeMemberRole as changeMemberRoleFor,
  leaveEstate as leaveEstateFor,
  removeMember as removeMemberFor,
} from "./memberManagement";

/**
 * Called by the app after every sign-in, before it resolves a slug: joins
 * every Estate that invited the caller's verified email address.
 */
export const acceptInvites = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in first.");
  const token = request.auth.token;
  return acceptInvitesFor(db, {
    uid: request.auth.uid,
    email: token.email,
    emailVerified: token.email_verified,
    displayName: typeof token.name === "string" ? token.name : undefined,
  });
});

/** Runs a member-management core, turning its refusals into HttpsErrors. */
async function asCallable<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (err) {
    if (err instanceof MemberManagementError) throw new HttpsError(err.code, err.message);
    throw err;
  }
}

function callerUid(request: { auth?: { uid: string } }): string {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in first.");
  return request.auth.uid;
}

/** {estateId, uid, role}: an Estate Admin changes anyone's role; one Estate Admin always remains. */
export const changeMemberRole = onCall((request) => {
  const uid = callerUid(request);
  return asCallable(() => changeMemberRoleFor(db, uid, request.data ?? {}));
});

/** {estateId, uid}: an Estate Admin removes a Member and their Interests. */
export const removeMember = onCall((request) => {
  const uid = callerUid(request);
  return asCallable(() => removeMemberFor(db, uid, request.data ?? {}));
});

/** {estateId}: the caller leaves the Estate, deleting their Interests. */
export const leaveEstate = onCall((request) => {
  const uid = callerUid(request);
  return asCallable(() => leaveEstateFor(db, uid, request.data ?? {}));
});
