/**
 * The I/O half of migrate-to-estates: reads the old top-level data, writes the
 * "portia" Estate under estates/{id}/, checks counts, and deletes the old data.
 * Planning lives in ./plan.ts. Entry point: scripts/migrate-to-estates.ts.
 */
import { randomUUID } from "node:crypto";
import { FieldValue, Timestamp, type DocumentReference, type Firestore } from "firebase-admin/firestore";
import { planMigration, type OldData, type Plan, type PlannedItem } from "./plan";

type Bucket = ReturnType<ReturnType<typeof import("firebase-admin/storage").getStorage>["bucket"]>;
export type FetchFn = (url: string) => Promise<Response>;
type Log = (line: string) => void;

export const ESTATE_NAME = "Portia Loosli";
export const ESTATE_SLUG = "portia";
/** Doc ID used when the Estate doesn't exist yet, so re-runs land on the same doc. */
const ESTATE_DOC_ID = "portia";
const BATCH_LIMIT = 400;

export interface MigrateOptions {
  db: Firestore;
  bucket: Bucket;
  dryRun: boolean;
  exclude: string[];
  fetchFn?: FetchFn;
  log?: Log;
}

export interface PhotoFailure {
  itemId: string;
  source: string;
  error: string;
}

export interface MigrateReport {
  estateId: string;
  plan: Plan;
  photoFailures: PhotoFailure[];
}

export async function readOldData(db: Firestore): Promise<OldData> {
  const [users, items, interests] = await Promise.all([
    db.collection("users").get(),
    db.collection("items").get(),
    db.collection("interests").get(),
  ]);
  return {
    users: users.docs.map((d) => ({ uid: d.id, ...d.data() })),
    items: items.docs.map((d) => ({ id: d.id, ...d.data() })),
    interests: interests.docs.map((d) => ({ id: d.id, ...(d.data() as { userId: string; itemId: string }) })),
  };
}

/** The existing Estate with slug "portia", if any. */
async function findEstate(db: Firestore): Promise<DocumentReference | null> {
  const snap = await db.collection("estates").where("slug", "==", ESTATE_SLUG).limit(1).get();
  return snap.empty ? null : snap.docs[0].ref;
}

export async function migrate(opts: MigrateOptions): Promise<MigrateReport> {
  const { db, bucket, dryRun, exclude } = opts;
  const log = opts.log ?? console.log;
  const fetchFn = opts.fetchFn ?? ((url: string) => fetch(url));

  const old = await readOldData(db);
  const plan = planMigration(old, { exclude });
  const estateRef = (await findEstate(db)) ?? db.collection("estates").doc(ESTATE_DOC_ID);
  const estateId = estateRef.id;

  printPlan(plan, old, estateId, log);

  // Photos first, so Item docs get their final { path, url } lists.
  const photoFailures: PhotoFailure[] = [];
  const photosByItem = new Map<string, { path: string; url: string }[]>();
  for (const item of plan.items) {
    photosByItem.set(item.id, await migratePhotos(item, estateId, bucket, dryRun, fetchFn, photoFailures));
  }
  log("");
  log(`Photo failures (dropped): ${photoFailures.length}`);
  for (const f of photoFailures) log(`  ${f.itemId}  ${f.source}  ${f.error}`);

  if (dryRun) {
    log("");
    log("Dry run: nothing written.");
    return { estateId, plan, photoFailures };
  }

  const existingEstate = await estateRef.get();
  const existingItems = new Map(
    (await estateRef.collection("items").get()).docs.map((d) => [d.id, d.data()]),
  );
  const now = Timestamp.now();

  const writes: [DocumentReference, Record<string, unknown>][] = [];
  writes.push([
    estateRef,
    {
      name: ESTATE_NAME,
      slug: ESTATE_SLUG,
      interestsOpen: existingEstate.data()?.interestsOpen ?? true,
      itemCounter: plan.itemCounter,
      createdAt: existingEstate.data()?.createdAt ?? now,
    },
  ]);
  for (const m of plan.members) writes.push([estateRef.collection("members").doc(m.uid), { ...m }]);
  for (const c of plan.categories) writes.push([estateRef.collection("categories").doc(c.id), { name: c.name }]);
  for (const l of plan.locations) writes.push([estateRef.collection("locations").doc(l.id), { name: l.name }]);
  for (const item of plan.items) {
    const existing = existingItems.get(item.id);
    writes.push([
      estateRef.collection("items").doc(item.id),
      {
        number: item.number,
        title: item.title,
        photos: photosByItem.get(item.id) ?? [],
        categoryId: item.categoryId,
        locationId: item.locationId,
        description: existing?.description ?? "",
        createdAt: existing?.createdAt ?? now,
        distributionStatus: existing?.distributionStatus ?? "undecided",
        recipientFamilyGroupIds: existing?.recipientFamilyGroupIds ?? [],
      },
    ]);
  }
  for (const i of plan.interests) {
    const { id, ...data } = i;
    writes.push([estateRef.collection("interests").doc(id), data]);
  }

  for (let start = 0; start < writes.length; start += BATCH_LIMIT) {
    const batch = db.batch();
    for (const [ref, data] of writes.slice(start, start + BATCH_LIMIT)) batch.set(ref, data);
    await batch.commit();
  }
  log("");
  log(`Wrote ${writes.length} documents under estates/${estateId}/.`);

  const counts = await verifyMigration({ db, estateId, exclude, plan });
  log(`Count check passed: ${counts}`);
  return { estateId, plan, photoFailures };
}

async function migratePhotos(
  item: PlannedItem,
  estateId: string,
  bucket: Bucket,
  dryRun: boolean,
  fetchFn: FetchFn,
  failures: PhotoFailure[],
): Promise<{ path: string; url: string }[]> {
  const photos: { path: string; url: string }[] = [];
  for (const source of item.photos) {
    const path = `estates/${estateId}/items/${item.id}/${source.fileId}`;
    const dest = bucket.file(path);
    const label = source.kind === "storage" ? source.oldPath : source.url;
    try {
      const [already] = await dest.exists();
      if (!already) {
        if (source.kind === "storage") {
          const [found] = await bucket.file(source.oldPath).exists();
          if (!found) throw new Error("Storage object not found");
          if (!dryRun) await bucket.file(source.oldPath).copy(dest);
        } else {
          if (dryRun) continue; // Downloads are attempted only on a real run.
          const res = await fetchFn(source.url);
          if (!res.ok) throw new Error(`download failed: HTTP ${res.status}`);
          const bytes = Buffer.from(await res.arrayBuffer());
          await dest.save(bytes, { contentType: res.headers.get("content-type") || "image/jpeg" });
        }
      }
      if (!dryRun) photos.push({ path, url: await downloadUrl(bucket, path) });
    } catch (err) {
      failures.push({ itemId: item.id, source: label, error: err instanceof Error ? err.message : String(err) });
    }
  }
  return photos;
}

/**
 * A Firebase download URL for the object, the same shape getDownloadURL()
 * returns. Reuses the object's token, creating one only the first time, so
 * re-runs produce the same URL. (getDownloadURL itself is refused by the
 * Storage emulator.)
 */
async function downloadUrl(bucket: Bucket, path: string): Promise<string> {
  const file = bucket.file(path);
  const [meta] = await file.getMetadata();
  let token = String(meta.metadata?.firebaseStorageDownloadTokens ?? "").split(",")[0];
  if (!token) {
    token = randomUUID();
    await file.setMetadata({ metadata: { firebaseStorageDownloadTokens: token } });
  }
  const emulator = process.env.FIREBASE_STORAGE_EMULATOR_HOST;
  const origin = emulator ? `http://${emulator.replace(/^https?:\/\//, "")}` : "https://firebasestorage.googleapis.com";
  return `${origin}/v0/b/${bucket.name}/o/${encodeURIComponent(path)}?alt=media&token=${token}`;
}

function printPlan(plan: Plan, old: OldData, estateId: string, log: Log) {
  const photoCount = plan.items.reduce((n, i) => n + i.photos.length, 0);
  const downloads = plan.items.reduce((n, i) => n + i.photos.filter((p) => p.kind === "download").length, 0);
  log(`Estate "${ESTATE_NAME}" (slug ${ESTATE_SLUG}) -> estates/${estateId}`);
  log("");
  log(`Members: ${plan.members.length}`);
  for (const m of plan.members) log(`  ${m.uid}  ${m.email}  ${m.displayName}  ${m.role}`);
  log(`Excluded users: ${plan.excludedUsers.length}`);
  for (const u of plan.excludedUsers) log(`  ${u.uid}  ${u.email ?? ""}  excluded`);
  log("");
  log(`Categories: ${plan.categories.length}`);
  for (const c of plan.categories) log(`  ${c.id}  ${c.name}`);
  log(`Locations: ${plan.locations.length}`);
  for (const l of plan.locations) log(`  ${l.id}  ${l.name}`);
  log("");
  log(`Items: ${plan.items.length} (counter -> ${plan.itemCounter})`);
  for (const i of plan.items) log(`  #${i.number}  ${i.title}  [${i.id}]  photos: ${i.photos.length}`);
  log("");
  log(`Photos: ${photoCount} (${downloads} Airtable fallback URLs to download)`);
  log(`Interests: ${old.interests.length} old -> ${plan.interests.length} new, ${plan.orphans.length} left out`);
  for (const o of plan.orphans) log(`  ${o.oldId}  uid=${o.uid}  item=${o.itemId}  ${o.reason}`);
}

export interface VerifyOptions {
  db: Firestore;
  estateId: string;
  exclude: string[];
  /** Precomputed plan; otherwise planned from the old data now. */
  plan?: Plan;
  /** When given, also checks every old Storage photo still present was copied. */
  bucket?: Bucket;
}

/**
 * The count check. Every planned Member, Item and Interest must exist in the
 * Estate; every old Interest must be either copied or explained as an orphan.
 * Throws on any unexplained loss. Returns a one-line summary.
 */
export async function verifyMigration(opts: VerifyOptions): Promise<string> {
  const { db, estateId, exclude, bucket } = opts;
  const old = await readOldData(db);
  const plan = opts.plan ?? planMigration(old, { exclude });
  const estateRef = db.collection("estates").doc(estateId);
  const problems: string[] = [];

  if (!(await estateRef.get()).exists) problems.push(`Estate estates/${estateId} is missing`);

  const [members, items, interests] = await Promise.all(
    ["members", "items", "interests"].map(async (c) => new Set((await estateRef.collection(c).get()).docs.map((d) => d.id))),
  );
  const missing = (kind: string, ids: string[], have: Set<string>) => {
    const lost = ids.filter((id) => !have.has(id));
    if (lost.length) problems.push(`${lost.length} ${kind} missing: ${lost.join(", ")}`);
  };
  missing("Members", plan.members.map((m) => m.uid), members);
  missing("Items", plan.items.map((i) => i.id), items);
  missing("Interests", plan.interests.map((i) => i.id), interests);

  const explained = plan.interests.length + plan.orphans.length;
  if (explained !== old.interests.length) {
    problems.push(`${old.interests.length} old Interests but ${explained} copied or explained`);
  }

  if (bucket) {
    for (const item of plan.items) {
      for (const p of item.photos) {
        if (p.kind !== "storage") continue;
        const [oldExists] = await bucket.file(p.oldPath).exists();
        if (!oldExists) continue;
        const [copied] = await bucket.file(`estates/${estateId}/items/${item.id}/${p.fileId}`).exists();
        if (!copied) problems.push(`photo ${p.oldPath} not copied for Item ${item.id}`);
      }
    }
  }

  if (problems.length) {
    throw new Error(`Count check FAILED for estates/${estateId}:\n  ${problems.join("\n  ")}`);
  }
  return `${plan.members.length} Members, ${plan.items.length} Items, ${old.interests.length} old Interests = ${plan.interests.length} copied + ${plan.orphans.length} orphans`;
}

export interface DeleteOldOptions {
  db: Firestore;
  bucket: Bucket;
  dryRun: boolean;
  exclude: string[];
  log?: Log;
}

/**
 * After the cut-over is checked: deletes top-level items and interests, the
 * public Storage items/ objects, and users.isAdmin. Refuses unless the new
 * Estate exists and passes the count check.
 */
export async function deleteOld(opts: DeleteOldOptions): Promise<void> {
  const { db, bucket, dryRun, exclude } = opts;
  const log = opts.log ?? console.log;

  const estateRef = await findEstate(db);
  if (!estateRef) throw new Error(`Refusing to delete: no Estate with slug "${ESTATE_SLUG}" exists.`);
  const counts = await verifyMigration({ db, estateId: estateRef.id, exclude, bucket });
  log(`Count check passed: ${counts}`);

  const [items, interests, admins] = await Promise.all([
    db.collection("items").listDocuments(),
    db.collection("interests").listDocuments(),
    db.collection("users").where("isAdmin", "in", [true, false]).get(),
  ]);
  const [files] = await bucket.getFiles({ prefix: "items/" });
  log(`To delete: ${items.length} items, ${interests.length} interests, ${files.length} Storage objects under items/, isAdmin on ${admins.size} users`);
  if (dryRun) {
    log("Dry run: nothing deleted.");
    return;
  }

  const refs = [...items, ...interests];
  for (let start = 0; start < refs.length; start += BATCH_LIMIT) {
    const batch = db.batch();
    for (const ref of refs.slice(start, start + BATCH_LIMIT)) batch.delete(ref);
    await batch.commit();
  }
  for (let start = 0; start < admins.docs.length; start += BATCH_LIMIT) {
    const batch = db.batch();
    for (const d of admins.docs.slice(start, start + BATCH_LIMIT)) batch.update(d.ref, { isAdmin: FieldValue.delete() });
    await batch.commit();
  }
  await bucket.deleteFiles({ prefix: "items/", force: true });
  log("Old data deleted.");
}
