/**
 * Member management (change role, remove Member, leave Estate) against the
 * Firestore emulator. `npm run test:scripts` starts it.
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { changeMemberRole, leaveEstate, removeMember } from "./memberManagement";
import { DATABASE_ID as DATABASE } from "./databaseId";

const PROJECT = "demo-moms-mementos";
const app = initializeApp({ projectId: PROJECT }, "member-management-test");
const db = getFirestore(app, DATABASE);

async function clearFirestore() {
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  if (!host) throw new Error("Run under the emulators: npm run test:scripts");
  await fetch(`http://${host}/emulator/v1/projects/${PROJECT}/databases/${DATABASE}/documents`, { method: "DELETE" });
}

async function seedMember(uid: string, role: "member" | "estateAdmin", estateId = "portia") {
  await db.doc(`estates/${estateId}/members/${uid}`).set({ uid, role, email: `${uid}@example.com`, displayName: uid });
}

async function roleOf(uid: string, estateId = "portia") {
  return (await db.doc(`estates/${estateId}/members/${uid}`).get()).get("role");
}

beforeEach(async () => {
  await clearFirestore();
  await db.doc("estates/portia").set({ name: "Portia", slug: "portia", interestsOpen: true, itemCounter: 1, createdAt: new Date() });
  await seedMember("admin", "estateAdmin");
  await seedMember("alice", "member");
});
afterAll(() => deleteApp(app));

describe("changeMemberRole", () => {
  it("lets an Estate Admin make a Member an Estate Admin", async () => {
    await changeMemberRole(db, "admin", { estateId: "portia", uid: "alice", role: "estateAdmin" });
    expect(await roleOf("alice")).toBe("estateAdmin");
  });

  it("refuses a Member who isn't an Estate Admin", async () => {
    await seedMember("bob", "member");
    await expect(changeMemberRole(db, "alice", { estateId: "portia", uid: "bob", role: "estateAdmin" })).rejects.toMatchObject({
      code: "permission-denied",
    });
    expect(await roleOf("bob")).toBe("member");
  });

  it("refuses to demote the last Estate Admin, with a clear message", async () => {
    await expect(changeMemberRole(db, "admin", { estateId: "portia", uid: "admin", role: "member" })).rejects.toMatchObject({
      code: "failed-precondition",
      message: expect.stringMatching(/only Estate Admin/),
    });
    expect(await roleOf("admin")).toBe("estateAdmin");
  });

  it("lets an Estate Admin demote themselves while another Estate Admin remains", async () => {
    await seedMember("bea", "estateAdmin");
    await changeMemberRole(db, "admin", { estateId: "portia", uid: "admin", role: "member" });
    expect(await roleOf("admin")).toBe("member");
  });

  it("rejects an unknown role or Member", async () => {
    await expect(changeMemberRole(db, "admin", { estateId: "portia", uid: "alice", role: "owner" })).rejects.toMatchObject({ code: "invalid-argument" });
    await expect(changeMemberRole(db, "admin", { estateId: "portia", uid: "nobody", role: "member" })).rejects.toMatchObject({ code: "not-found" });
  });
});

async function seedInterest(uid: string, itemId: string, estateId = "portia") {
  await db.doc(`estates/${estateId}/interests/${uid}_${itemId}`).set({ uid, itemId, email: `${uid}@example.com`, displayName: uid, createdAt: new Date() });
}
const exists = async (path: string) => (await db.doc(path).get()).exists;

describe("removeMember", () => {
  it("deletes the member record and that Member's Interests, and leaves Recipients and others' Interests alone", async () => {
    await seedMember("bob", "member");
    await db.doc("estates/portia/items/item1").set({ number: 1, title: "Teapot", distributionStatus: "given", recipientFamilyGroupIds: ["smith"] });
    await seedInterest("alice", "item1");
    await seedInterest("alice", "item2");
    await seedInterest("bob", "item1");
    await seedInterest("alice", "item1", "other");

    const result = await removeMember(db, "admin", { estateId: "portia", uid: "alice" });

    expect(result).toEqual({ interestsDeleted: 2 });
    expect(await exists("estates/portia/members/alice")).toBe(false);
    expect(await exists("estates/portia/interests/alice_item1")).toBe(false);
    expect(await exists("estates/portia/interests/alice_item2")).toBe(false);
    expect(await exists("estates/portia/interests/bob_item1")).toBe(true);
    expect(await exists("estates/other/interests/alice_item1")).toBe(true);
    expect((await db.doc("estates/portia/items/item1").get()).get("recipientFamilyGroupIds")).toEqual(["smith"]);
  });

  it("takes the removed Member out of their Family Group (it lives on the member record)", async () => {
    await db.doc("estates/portia/members/alice").update({ familyGroupId: "smith" });
    await removeMember(db, "admin", { estateId: "portia", uid: "alice" });
    expect(await exists("estates/portia/members/alice")).toBe(false);
  });

  it("refuses a Member who isn't an Estate Admin", async () => {
    await seedMember("bob", "member");
    await expect(removeMember(db, "alice", { estateId: "portia", uid: "bob" })).rejects.toMatchObject({ code: "permission-denied" });
    expect(await exists("estates/portia/members/bob")).toBe(true);
  });

  it("refuses to remove the last Estate Admin, with a clear message", async () => {
    await expect(removeMember(db, "admin", { estateId: "portia", uid: "admin" })).rejects.toMatchObject({
      code: "failed-precondition",
      message: expect.stringMatching(/only Estate Admin/),
    });
    expect(await exists("estates/portia/members/admin")).toBe(true);
  });

  it("removes another Estate Admin while one remains", async () => {
    await seedMember("bea", "estateAdmin");
    await removeMember(db, "admin", { estateId: "portia", uid: "bea" });
    expect(await exists("estates/portia/members/bea")).toBe(false);
  });
});

describe("leaveEstate", () => {
  it("deletes the caller's member record and Interests", async () => {
    await seedInterest("alice", "item1");
    expect(await leaveEstate(db, "alice", { estateId: "portia" })).toEqual({ interestsDeleted: 1 });
    expect(await exists("estates/portia/members/alice")).toBe(false);
    expect(await exists("estates/portia/interests/alice_item1")).toBe(false);
  });

  it("refuses the last Estate Admin, with a clear message", async () => {
    await expect(leaveEstate(db, "admin", { estateId: "portia" })).rejects.toMatchObject({
      code: "failed-precondition",
      message: expect.stringMatching(/only Estate Admin/),
    });
    expect(await exists("estates/portia/members/admin")).toBe(true);
  });

  it("lets an Estate Admin leave while another Estate Admin remains", async () => {
    await seedMember("bea", "estateAdmin");
    await leaveEstate(db, "admin", { estateId: "portia" });
    expect(await exists("estates/portia/members/admin")).toBe(false);
  });

  it("refuses someone who isn't a Member", async () => {
    await expect(leaveEstate(db, "stranger", { estateId: "portia" })).rejects.toMatchObject({ code: "not-found" });
  });
});
