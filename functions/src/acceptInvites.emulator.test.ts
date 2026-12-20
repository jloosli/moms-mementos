/**
 * acceptInvites against the Firestore emulator. `npm run test:scripts` starts it.
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { acceptInvites } from "./acceptInvites";
import { DATABASE_ID as DATABASE } from "./databaseId";

const PROJECT = "demo-moms-mementos";
const app = initializeApp({ projectId: PROJECT }, "accept-invites-test");
const db = getFirestore(app, DATABASE);

async function clearFirestore() {
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  if (!host) throw new Error("Run under the emulators: npm run test:scripts");
  await fetch(`http://${host}/emulator/v1/projects/${PROJECT}/databases/${DATABASE}/documents`, { method: "DELETE" });
}

async function seedEstate(id: string) {
  await db.doc(`estates/${id}`).set({ name: id, slug: id, interestsOpen: true, itemCounter: 0, createdAt: new Date() });
}

// Same shape the Members area (src/lib/inviteData.ts) and the Operator scripts write.
async function seedInvite(estateId: string, email: string, role = "member", invitedBy = "admin") {
  await db.doc(`estates/${estateId}/invites/${email}`).set({ email, role, invitedBy, createdAt: new Date() });
}

const foo = { uid: "foo-uid", email: "foo@example.com", emailVerified: true, displayName: "Foo Bar" };

beforeEach(clearFirestore);
afterAll(() => deleteApp(app));

describe("acceptInvites", () => {
  it("makes the invited person a Member of every Estate that invited them, and deletes those Invites", async () => {
    await seedEstate("portia");
    await seedEstate("smith");
    await seedEstate("unrelated");
    await seedInvite("portia", "foo@example.com", "member");
    await seedInvite("smith", "foo@example.com", "estateAdmin", "operator");
    await seedInvite("unrelated", "someone@example.com");

    const result = await acceptInvites(db, foo);

    expect(result.joined.sort()).toEqual(["portia", "smith"]);
    expect((await db.doc("estates/portia/members/foo-uid").get()).data()).toEqual({
      uid: "foo-uid", role: "member", email: "foo@example.com", displayName: "Foo Bar",
    });
    expect((await db.doc("estates/smith/members/foo-uid").get()).data()).toMatchObject({ role: "estateAdmin" });
    expect((await db.doc("estates/portia/invites/foo@example.com").get()).exists).toBe(false);
    expect((await db.doc("estates/smith/invites/foo@example.com").get()).exists).toBe(false);
    expect((await db.doc("estates/unrelated/invites/someone@example.com").get()).exists).toBe(true);
    expect((await db.doc("estates/unrelated/members/foo-uid").get()).exists).toBe(false);
  });

  it("matches an Invite for Foo@Example.com however the sign-in address is cased", async () => {
    await seedEstate("portia");
    // Invites are stored lower-cased; the Members area lower-cases "Foo@Example.com".
    await seedInvite("portia", "foo@example.com");
    const result = await acceptInvites(db, { ...foo, email: "Foo@Example.COM" });
    expect(result.joined).toEqual(["portia"]);
    expect((await db.doc("estates/portia/members/foo-uid").get()).data()).toMatchObject({ email: "foo@example.com" });
  });

  it("grants nothing once the Invite has been revoked", async () => {
    await seedEstate("portia");
    await seedInvite("portia", "foo@example.com");
    await db.doc("estates/portia/invites/foo@example.com").delete();
    expect((await acceptInvites(db, foo)).joined).toEqual([]);
    expect((await db.doc("estates/portia/members/foo-uid").get()).exists).toBe(false);
  });

  it("ignores an unverified or missing email address", async () => {
    await seedEstate("portia");
    await seedInvite("portia", "foo@example.com");
    expect((await acceptInvites(db, { ...foo, emailVerified: false })).joined).toEqual([]);
    expect((await acceptInvites(db, { ...foo, email: undefined })).joined).toEqual([]);
    expect((await db.doc("estates/portia/members/foo-uid").get()).exists).toBe(false);
    expect((await db.doc("estates/portia/invites/foo@example.com").get()).exists).toBe(true);
  });

  it("keeps an existing membership and role, and clears the Invite", async () => {
    await seedEstate("portia");
    await db.doc("estates/portia/members/foo-uid").set({ uid: "foo-uid", role: "estateAdmin", email: "foo@example.com", displayName: "Foo" });
    await seedInvite("portia", "foo@example.com", "member");
    expect((await acceptInvites(db, foo)).joined).toEqual([]);
    expect((await db.doc("estates/portia/members/foo-uid").get()).data()).toMatchObject({ role: "estateAdmin" });
    expect((await db.doc("estates/portia/invites/foo@example.com").get()).exists).toBe(false);
  });

  it("does nothing, harmlessly, when there are no Invites (it runs after every sign-in)", async () => {
    expect((await acceptInvites(db, foo)).joined).toEqual([]);
  });
});
