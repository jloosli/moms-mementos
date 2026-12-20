// Cloud Functions for Mom's Mementos. The Airtable sync was retired with
// multi-tenant Estates (#24); Estate membership functions live here.
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { acceptInvites as acceptInvitesFor } from "./acceptInvites";
import { db } from "./db";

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
