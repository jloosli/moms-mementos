/**
 * Runs the Operator scripts' logic against the Firestore and Storage emulators.
 * `npm run test:scripts` starts them.
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { createEstate, deleteEstate, updateEstate } from "./ops";
import { DATABASE_ID as DATABASE } from "./databaseId";
import { firestoreSettings } from "./admin";

const PROJECT = "demo-moms-mementos";
const app = initializeApp({ projectId: PROJECT }, "estate-ops-test");
const db = getFirestore(app, DATABASE);
// The scripts run with preferRest, which changes how transactions behave on the emulator.
db.settings(firestoreSettings());
const bucket = getStorage(app).bucket(`${PROJECT}.appspot.com`);

async function clearEmulators() {
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  if (!host) throw new Error("Run under the emulators: npm run test:scripts");
  await fetch(`http://${host}/emulator/v1/projects/${PROJECT}/databases/${DATABASE}/documents`, { method: "DELETE" });
  await bucket.deleteFiles({ force: true });
}

function capture() {
  const lines: string[] = [];
  return { lines, log: (line: string) => lines.push(line), out: () => lines.join("\n") };
}

async function estatesBySlug(slug: string) {
  return (await db.collection("estates").where("slug", "==", slug).get()).docs;
}

beforeEach(clearEmulators);
afterAll(() => deleteApp(app));

describe("createEstate", () => {
  it("creates the Estate with an empty counter, Interests open, an Invite per admin, and prints the invite message", async () => {
    const c = capture();
    const { estateId } = await createEstate({
      db,
      name: "Smith Family",
      slug: "smith",
      admins: ["Ann@Example.com", "bob@example.com"],
      dryRun: false,
      appUrl: "https://app.test",
      log: c.log,
    });
    const estate = await db.doc(`estates/${estateId}`).get();
    expect(estate.data()).toMatchObject({ name: "Smith Family", slug: "smith", interestsOpen: true, itemCounter: 0 });
    expect(estate.data()!.createdAt).toBeDefined();
    const invites = await estate.ref.collection("invites").get();
    expect(invites.docs.map((d) => d.id).sort()).toEqual(["ann@example.com", "bob@example.com"]);
    for (const d of invites.docs) expect(d.data()).toMatchObject({ role: "estateAdmin", email: d.id, invitedBy: "operator" });
    expect((await estate.ref.listCollections()).map((col) => col.id)).toEqual(["invites"]);
    expect(c.out()).toContain("https://app.test/e/smith");
  });

  it("writes nothing on a dry run", async () => {
    const c = capture();
    await createEstate({ db, name: "Smith", slug: "smith", admins: ["ann@example.com"], dryRun: true, log: c.log });
    expect((await db.collection("estates").get()).size).toBe(0);
    expect(c.out()).toMatch(/dry run/i);
  });

  it("fails with a clear error on a bad slug", async () => {
    await expect(
      createEstate({ db, name: "Smith", slug: "Smith Family", admins: ["ann@example.com"], dryRun: false, log: () => {} }),
    ).rejects.toThrow(/lowercase letters, digits and hyphens/);
    expect((await db.collection("estates").get()).size).toBe(0);
  });

  it("fails with a clear error on a taken slug", async () => {
    await createEstate({ db, name: "Smith", slug: "smith", admins: ["ann@example.com"], dryRun: false, log: () => {} });
    await expect(
      createEstate({ db, name: "Other Smiths", slug: "smith", admins: ["x@example.com"], dryRun: false, log: () => {} }),
    ).rejects.toThrow(/slug "smith" is already taken/i);
    expect(await estatesBySlug("smith")).toHaveLength(1);
  });

  it("requires at least one admin with a plausible address", async () => {
    await expect(createEstate({ db, name: "Smith", slug: "smith", admins: [], dryRun: false, log: () => {} })).rejects.toThrow(/--admin/);
    await expect(
      createEstate({ db, name: "Smith", slug: "smith", admins: ["not-an-email"], dryRun: false, log: () => {} }),
    ).rejects.toThrow(/not-an-email/);
  });
});

describe("updateEstate", () => {
  async function seedEstate(slug = "smith", name = "Smith") {
    const { estateId } = await createEstate({ db, name, slug, admins: ["ann@example.com"], dryRun: false, log: () => {} });
    return estateId;
  }

  it("renames and re-slugs the Estate, leaving its other fields alone", async () => {
    const id = await seedEstate();
    await db.doc(`estates/${id}`).update({ itemCounter: 7, interestsOpen: false });
    await updateEstate({ db, estate: "smith", name: "The Smiths", newSlug: "the-smiths", admins: [], dryRun: false, log: () => {} });
    expect((await db.doc(`estates/${id}`).get()).data()).toMatchObject({
      name: "The Smiths",
      slug: "the-smiths",
      itemCounter: 7,
      interestsOpen: false,
    });
  });

  it("adds an Estate Admin Invite for --admin and prints the invite message with the current slug", async () => {
    const id = await seedEstate();
    const c = capture();
    await updateEstate({ db, estate: "smith", admins: ["Cat@Example.com"], dryRun: false, appUrl: "https://app.test", log: c.log });
    const invite = await db.doc(`estates/${id}/invites/cat@example.com`).get();
    expect(invite.data()).toMatchObject({ role: "estateAdmin", email: "cat@example.com" });
    expect(c.out()).toContain("https://app.test/e/smith");
  });

  it("fails with a clear error when the Estate doesn't exist", async () => {
    await expect(updateEstate({ db, estate: "nobody", name: "X", admins: [], dryRun: false, log: () => {} })).rejects.toThrow(
      /No Estate with slug "nobody"/,
    );
  });

  it("fails with a clear error on a bad or taken new slug", async () => {
    await seedEstate("smith");
    await seedEstate("jones", "Jones");
    await expect(updateEstate({ db, estate: "smith", newSlug: "Bad Slug", admins: [], dryRun: false, log: () => {} })).rejects.toThrow(
      /lowercase letters, digits and hyphens/,
    );
    await expect(updateEstate({ db, estate: "smith", newSlug: "jones", admins: [], dryRun: false, log: () => {} })).rejects.toThrow(
      /slug "jones" is already taken/i,
    );
    expect(await estatesBySlug("smith")).toHaveLength(1);
  });

  it("refuses when there's nothing to change", async () => {
    await seedEstate();
    await expect(updateEstate({ db, estate: "smith", admins: [], dryRun: false, log: () => {} })).rejects.toThrow(/Nothing to change/);
  });

  it("writes nothing on a dry run", async () => {
    const id = await seedEstate();
    const before = (await db.doc(`estates/${id}`).get()).data();
    await updateEstate({ db, estate: "smith", name: "New", newSlug: "new", admins: ["cat@example.com"], dryRun: true, log: () => {} });
    expect((await db.doc(`estates/${id}`).get()).data()).toEqual(before);
    expect((await db.doc(`estates/${id}/invites/cat@example.com`).get()).exists).toBe(false);
  });
});

describe("deleteEstate", () => {
  let smithId: string;
  let jonesId: string;
  const photoPaths = () => [`estates/${smithId}/items/i1/a.jpg`, `estates/${smithId}/items/i2/b.jpg`];

  beforeEach(async () => {
    smithId = (await createEstate({ db, name: "Smith", slug: "smith", admins: ["ann@example.com"], dryRun: false, log: () => {} })).estateId;
    jonesId = (await createEstate({ db, name: "Jones", slug: "jones", admins: ["jo@example.com"], dryRun: false, log: () => {} })).estateId;
    const smith = db.doc(`estates/${smithId}`);
    const batch = db.batch();
    batch.set(smith.collection("members").doc("u1"), { uid: "u1", role: "estateAdmin", email: "ann@example.com" });
    batch.set(smith.collection("items").doc("i1"), { number: 1, title: "Lamp", createdAt: Timestamp.fromMillis(5000) });
    batch.set(smith.collection("items").doc("i2"), { number: 2, title: "Clock" });
    batch.set(smith.collection("interests").doc("u1_i1"), { uid: "u1", itemId: "i1" });
    batch.set(smith.collection("categories").doc("lighting"), { name: "Lighting" });
    batch.set(db.doc(`estates/${jonesId}/items/j1`), { number: 1, title: "Desk" });
    await batch.commit();
    await bucket.file(photoPaths()[0]).save(Buffer.from([1, 2, 3]));
    await bucket.file(photoPaths()[1]).save(Buffer.from([4, 5]));
    await bucket.file(`estates/${jonesId}/items/j1/c.jpg`).save(Buffer.from([6]));
  });

  function newBackupDir() {
    return path.join(fs.mkdtempSync(path.join(os.tmpdir(), "estate-backup-test-")), "backup");
  }

  async function smithDocCount() {
    const smith = db.doc(`estates/${smithId}`);
    let n = (await smith.get()).exists ? 1 : 0;
    for (const col of await smith.listCollections()) n += (await col.get()).size;
    return n;
  }

  it("stops, writing and deleting nothing, when the typed confirmation doesn't match the slug", async () => {
    const backupDir = newBackupDir();
    await expect(
      deleteEstate({ db, bucket, estate: "smith", confirmation: "smiht", backupDir, dryRun: false, log: () => {} }),
    ).rejects.toThrow(/didn't match/);
    expect(await smithDocCount()).toBe(7);
    expect(fs.existsSync(backupDir)).toBe(false);
  });

  it("backs up every doc and photo, then deletes everything under the Estate and nothing else", async () => {
    const backupDir = newBackupDir();
    await deleteEstate({ db, bucket, estate: "smith", confirmation: "smith", backupDir, dryRun: false, log: () => {} });

    const docs = JSON.parse(fs.readFileSync(path.join(backupDir, "firestore.json"), "utf8"));
    expect(Object.keys(docs).sort()).toEqual(
      [
        `estates/${smithId}`,
        `estates/${smithId}/categories/lighting`,
        `estates/${smithId}/interests/u1_i1`,
        `estates/${smithId}/invites/ann@example.com`,
        `estates/${smithId}/items/i1`,
        `estates/${smithId}/items/i2`,
        `estates/${smithId}/members/u1`,
      ].sort(),
    );
    expect(docs[`estates/${smithId}`]).toMatchObject({ name: "Smith", slug: "smith" });
    expect(docs[`estates/${smithId}/items/i1`]).toMatchObject({ title: "Lamp" });
    expect([...fs.readFileSync(path.join(backupDir, "storage", photoPaths()[0]))]).toEqual([1, 2, 3]);
    expect([...fs.readFileSync(path.join(backupDir, "storage", photoPaths()[1]))]).toEqual([4, 5]);

    expect(await smithDocCount()).toBe(0);
    const [left] = await bucket.getFiles({ prefix: `estates/${smithId}/` });
    expect(left).toEqual([]);
    expect((await db.doc(`estates/${jonesId}/items/j1`).get()).exists).toBe(true);
    expect((await bucket.file(`estates/${jonesId}/items/j1/c.jpg`).exists())[0]).toBe(true);
  });

  it("deletes nothing when the backup can't be written", async () => {
    const blocker = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "estate-backup-test-")), "a-file");
    fs.writeFileSync(blocker, "not a directory");
    await expect(
      deleteEstate({ db, bucket, estate: "smith", confirmation: "smith", backupDir: path.join(blocker, "backup"), dryRun: false, log: () => {} }),
    ).rejects.toThrow();
    expect(await smithDocCount()).toBe(7);
    expect((await bucket.file(photoPaths()[0]).exists())[0]).toBe(true);
  });

  it("deletes without a backup when backupDir is null (--no-backup)", async () => {
    await deleteEstate({ db, bucket, estate: "smith", confirmation: "smith", backupDir: null, dryRun: false, log: () => {} });
    expect(await smithDocCount()).toBe(0);
  });

  it("writes and deletes nothing on a dry run, and says what it would delete", async () => {
    const backupDir = newBackupDir();
    const c = capture();
    await deleteEstate({ db, bucket, estate: "smith", confirmation: "smith", backupDir, dryRun: true, log: c.log });
    expect(await smithDocCount()).toBe(7);
    expect(fs.existsSync(backupDir)).toBe(false);
    expect(c.out()).toMatch(/7 docs.*2 photos/);
  });

  it("fails with a clear error when the Estate doesn't exist", async () => {
    await expect(
      deleteEstate({ db, bucket, estate: "nobody", confirmation: "nobody", backupDir: null, dryRun: false, log: () => {} }),
    ).rejects.toThrow(/No Estate with slug "nobody"/);
  });
});
