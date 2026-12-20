/**
 * Runs the migration against the Firestore and Storage emulators: the old data is
 * seeded in the database literally named "default" (the source) and the Estate is
 * expected in "(default)" (the target). `npm run test:scripts` starts them.
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { deleteOld, migrate, verifyMigration, type FetchFn } from "./run";

const PROJECT = "demo-moms-mementos";
const app = initializeApp({ projectId: PROJECT }, "migrate-test");
const SOURCE_DATABASE = "default";
const TARGET_DATABASE = "(default)";
/** The legacy data, read and (by --delete-old) deleted. */
const source = getFirestore(app, SOURCE_DATABASE);
/** Where the Estate and the Members' profiles are written. */
const db = getFirestore(app, TARGET_DATABASE);
const bucket = getStorage(app).bucket(`${PROJECT}.appspot.com`);

const LAMP_PHOTO_URL = `https://storage.googleapis.com/${bucket.name}/items/rec1/att1_lamp.jpg`;
const GOOD_AIRTABLE_URL = "https://v5.airtableusercontent.com/good/lamp2.jpg";
const BAD_AIRTABLE_URL = "https://v5.airtableusercontent.com/expired/chair.jpg";

const fakeFetch: FetchFn = async (url) =>
  url === GOOD_AIRTABLE_URL
    ? new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/jpeg" } })
    : new Response("gone", { status: 410 });

async function clearEmulators() {
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  if (!host) throw new Error("Run under the emulators: npm run test:scripts");
  for (const database of [SOURCE_DATABASE, TARGET_DATABASE]) {
    await fetch(`http://${host}/emulator/v1/projects/${PROJECT}/databases/${database}/documents`, {
      method: "DELETE",
    });
  }
  await bucket.deleteFiles({ force: true });
}

async function seed() {
  const t = (s: number) => Timestamp.fromMillis(s * 1000);
  const batch = source.batch();
  batch.set(source.doc("users/u1"), { email: "ann@example.com", displayName: "Ann", isAdmin: true });
  batch.set(source.doc("users/u2"), { email: "bob@example.com", displayName: "Bob", isAdmin: false });
  batch.set(source.doc("users/stranger"), { email: "x@example.com", displayName: "X", isAdmin: false });
  batch.set(source.doc("items/rec1"), {
    title: "Lamp",
    imageUrl: LAMP_PHOTO_URL,
    imageUrls: [LAMP_PHOTO_URL, GOOD_AIRTABLE_URL],
    category: "Lighting",
    location: "Den",
    airtableRecordId: "rec1",
    lastSynced: t(1),
  });
  batch.set(source.doc("items/rec2"), {
    title: "Armchair",
    imageUrl: BAD_AIRTABLE_URL,
    imageUrls: [BAD_AIRTABLE_URL],
    category: " lighting",
    location: "den ",
    airtableRecordId: "rec2",
    lastSynced: t(1),
  });
  batch.set(source.doc("items/rec3"), { title: "clock", imageUrl: "", category: "", location: "" });
  batch.set(source.doc("interests/i1"), { userId: "u1", itemId: "rec1", userEmail: "ann@example.com", userName: "Ann", createdAt: t(10) });
  batch.set(source.doc("interests/i1dup"), { userId: "u1", itemId: "rec1", userEmail: "ann@example.com", userName: "Ann", createdAt: t(20) });
  batch.set(source.doc("interests/i2"), { userId: "u2", itemId: "rec1", userEmail: "bob@example.com", userName: "Bob", createdAt: t(11) });
  batch.set(source.doc("interests/i3"), { userId: "u2", itemId: "gone", userEmail: "bob@example.com", userName: "Bob", createdAt: t(12) });
  batch.set(source.doc("interests/i4"), { userId: "stranger", itemId: "rec2", userEmail: "x@example.com", userName: "X", createdAt: t(13) });
  await batch.commit();
  await bucket.file("items/rec1/att1_lamp.jpg").save(Buffer.from([9, 9, 9]), { contentType: "image/jpeg" });
}

/** Every doc under estates/, keyed by path, plus every Storage object under estates/. */
async function snapshotEstates() {
  const docs: Record<string, unknown> = {};
  for (const estate of (await db.collection("estates").get()).docs) {
    docs[estate.ref.path] = estate.data();
    for (const sub of await estate.ref.listCollections()) {
      for (const d of (await sub.get()).docs) docs[d.ref.path] = d.data();
    }
  }
  const [files] = await bucket.getFiles({ prefix: "estates/" });
  return { docs: JSON.parse(JSON.stringify(docs)), files: files.map((f) => f.name).sort() };
}

function run(opts: { dryRun?: boolean; exclude?: string[] } = {}) {
  const lines: string[] = [];
  const promise = migrate({
    source,
    target: db,
    bucket,
    dryRun: opts.dryRun ?? false,
    exclude: opts.exclude ?? ["stranger"],
    fetchFn: fakeFetch,
    log: (line) => lines.push(line),
  });
  return { promise, lines };
}

beforeEach(async () => {
  await clearEmulators();
  await seed();
});

afterAll(() => deleteApp(app));

describe("migrate --dry-run", () => {
  it("prints Members, lists, Item numbers, photo and Interest counts and orphans, and writes nothing", async () => {
    const { promise, lines } = run({ dryRun: true });
    await promise;
    const out = lines.join("\n");
    expect(out).toMatch(/Source: Firestore database "default"/);
    expect(out).toMatch(/Target: Firestore database "\(default\)"/);
    expect(out).toMatch(/u1.*ann@example\.com.*estateAdmin/);
    expect(out).toMatch(/u2.*bob@example\.com.*member/);
    expect(out).toMatch(/stranger.*excluded/i);
    expect(out).toMatch(/Categories.*\n.*Lighting/);
    expect(out).toMatch(/Locations.*\n.*Den/);
    expect(out).toMatch(/#1\s+Armchair/);
    expect(out).toMatch(/#2\s+clock/);
    expect(out).toMatch(/#3\s+Lamp/);
    expect(out).toMatch(/Photos: 3/);
    expect(out).toMatch(/Interests: 5 old -> 2 new/);
    expect(out).toMatch(/i3.*deletedItem/);
    expect(out).toMatch(/i4.*excludedPerson/);
    expect(out).toMatch(/i1dup.*duplicate/);
    expect(await snapshotEstates()).toEqual({ docs: {}, files: [] });
    expect((await db.collection("users").get()).size).toBe(0);
  });
});

describe("migrate", () => {
  it("creates the portia Estate with Members, lists, numbered Items, photos and Interests", async () => {
    const { promise, lines } = run();
    const report = await promise;
    expect(report.photoFailures).toEqual([
      { itemId: "rec2", source: BAD_AIRTABLE_URL, error: "download failed: HTTP 410" },
    ]);
    const estate = await db.doc(`estates/${report.estateId}`).get();
    expect(estate.data()).toMatchObject({ name: "Portia Loosli", slug: "portia", interestsOpen: true, itemCounter: 3 });

    const members = await estate.ref.collection("members").get();
    expect(members.docs.map((d) => [d.id, d.data().role]).sort()).toEqual([
      ["u1", "estateAdmin"],
      ["u2", "member"],
    ]);

    const lamp = (await estate.ref.collection("items").doc("rec1").get()).data()!;
    expect(lamp).toMatchObject({ number: 3, title: "Lamp", categoryId: "lighting", locationId: "den", description: "" });
    expect(lamp.airtableRecordId).toBeUndefined();
    expect(lamp.photos.map((p: { path: string }) => p.path)).toEqual([
      `estates/${report.estateId}/items/rec1/att1_lamp.jpg`,
      expect.stringMatching(new RegExp(`^estates/${report.estateId}/items/rec1/airtable-`)),
    ]);
    for (const p of lamp.photos) expect(p.url).toMatch(/^https?:\/\//);
    const [copied] = await bucket.file(lamp.photos[0].path).download();
    expect([...copied]).toEqual([9, 9, 9]);

    const chair = (await estate.ref.collection("items").doc("rec2").get()).data()!;
    expect(chair.photos).toEqual([]);
    expect(lines.join("\n")).toContain(BAD_AIRTABLE_URL);

    const interests = await estate.ref.collection("interests").get();
    expect(interests.docs.map((d) => d.id).sort()).toEqual(["u1_rec1", "u2_rec1"]);
    expect(interests.docs.find((d) => d.id === "u1_rec1")!.data().createdAt.toMillis()).toBe(10_000);
  });

  it("copies the Members' profiles into the target database without isAdmin, and leaves the source alone", async () => {
    await run().promise;
    const users = await db.collection("users").get();
    expect(Object.fromEntries(users.docs.map((d) => [d.id, d.data()]))).toEqual({
      u1: { email: "ann@example.com", displayName: "Ann" },
      u2: { email: "bob@example.com", displayName: "Bob" },
    });
    expect((await source.doc("users/u1").get()).data()?.isAdmin).toBe(true);
    expect((await source.collection("estates").get()).size).toBe(0);
  });

  it("keeps a higher itemCounter on a re-run (Items added in the app since)", async () => {
    const { estateId } = await run().promise;
    await db.doc(`estates/${estateId}`).update({ itemCounter: 10 });
    await run().promise;
    expect((await db.doc(`estates/${estateId}`).get()).data()?.itemCounter).toBe(10);
  });

  it("refuses a re-run that excludes someone who is already a Member, saying how to remove them", async () => {
    await run({ exclude: [] }).promise;
    const { promise } = run({ exclude: ["stranger"] });
    await expect(promise).rejects.toThrow(/stranger.*already a Member[\s\S]*remove/i);
    expect((await db.doc("estates/portia/members/stranger").get()).exists).toBe(true);
  });

  it("leaves identical data when run a second time", async () => {
    await run().promise;
    const first = await snapshotEstates();
    await run().promise;
    expect(await snapshotEstates()).toEqual(first);
  });
});

describe("count check", () => {
  it("fails loudly when an Interest goes missing without explanation", async () => {
    const { estateId } = await run().promise;
    await db.doc(`estates/${estateId}/interests/u2_rec1`).delete();
    await expect(verifyMigration({ source, target: db, estateId, exclude: ["stranger"] })).rejects.toThrow(/u2_rec1/);
  });

  it("fails when a Member's profile is missing from the target database", async () => {
    const { estateId } = await run().promise;
    await db.doc("users/u2").delete();
    await expect(verifyMigration({ source, target: db, estateId, exclude: ["stranger"] })).rejects.toThrow(/profile.*u2/);
  });
});

describe("deleteOld", () => {
  it("refuses to run when the new Estate doesn't exist", async () => {
    await expect(deleteOld({ source, target: db, bucket, dryRun: false, exclude: [], log: () => {} })).rejects.toThrow(/Estate/);
    expect((await source.collection("items").get()).size).toBe(3);
  });

  it("refuses to run when the new Estate's counts don't match", async () => {
    const { estateId } = await run().promise;
    await db.doc(`estates/${estateId}/items/rec3`).delete();
    await expect(deleteOld({ source, target: db, bucket, dryRun: false, exclude: ["stranger"], log: () => {} })).rejects.toThrow(/rec3/);
    expect((await source.collection("items").get()).size).toBe(3);
  });

  it("deletes the old users, items, interests and public photos from the source once the Estate checks out", async () => {
    await run().promise;
    await deleteOld({ source, target: db, bucket, dryRun: false, exclude: ["stranger"], log: () => {} });
    for (const c of ["users", "items", "interests"]) expect((await source.collection(c).get()).size).toBe(0);
    const [oldFiles] = await bucket.getFiles({ prefix: "items/" });
    expect(oldFiles).toEqual([]);
    const users = await db.collection("users").get();
    expect(users.docs.map((u) => u.id).sort()).toEqual(["u1", "u2"]);
    for (const u of users.docs) expect(u.data().isAdmin).toBeUndefined();
    expect((await snapshotEstates()).files.length).toBeGreaterThan(0);
  });

  it("deletes nothing on a dry run", async () => {
    await run().promise;
    const lines: string[] = [];
    await deleteOld({ source, target: db, bucket, dryRun: true, exclude: ["stranger"], log: (l) => lines.push(l) });
    expect(lines.join("\n")).toMatch(/Source: Firestore database "default"/);
    expect((await source.collection("users").get()).size).toBe(3);
    expect((await source.collection("items").get()).size).toBe(3);
  });
});
