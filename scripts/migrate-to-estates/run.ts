/**
 * The I/O half of migrate-to-estates: reads the old top-level data from the
 * source database, writes the "portia" Estate under estates/{id}/ (and the
 * Members' users/{uid} profiles, without isAdmin) in the target database, checks
 * counts, and deletes the old data from the source. In production the source is
 * the database literally named "default" and the target is "(default)".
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

/** The two databases: the old top-level data is read from `source`, the Estate written to `target`. */
export interface Databases {
  source: Firestore;
  target: Firestore;
}

export interface MigrateOptions extends Databases {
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

export async function readOldData(source: Firestore): Promise<OldData> {
  const [users, items, interests] = await Promise.all([
    source.collection("users").get(),
    source.collection("items").get(),
    source.collection("interests").get(),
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
  const { source, target: db, bucket, dryRun, exclude } = opts;
  const log = opts.log ?? console.log;
  const fetchFn = opts.fetchFn ?? ((url: string) => fetch(url));

  const old = await readOldData(source);
  const plan = planMigration(old, { exclude });
  logDatabases(opts, log);
  const estateRef = (await findEstate(db)) ?? db.collection("estates").doc(ESTATE_DOC_ID);
  const estateId = estateRef.id;
  await refuseExcludedMembers(estateRef, exclude);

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
      // Items added in the app since an earlier run took numbers above the legacy ones.
      itemCounter: Math.max(Number(existingEstate.data()?.itemCounter) || 0, plan.itemCounter),
      createdAt: existingEstate.data()?.createdAt ?? now,
    },
  ]);
  for (const m of plan.members) writes.push([estateRef.collection("members").doc(m.uid), { ...m }]);
  const profiles = memberProfiles(old, plan);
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
  // Profiles are merged, so a lastLogin the new app already wrote survives a re-run.
  const profileWrites = [...profiles].map(([uid, data]) => [db.collection("users").doc(uid), data] as const);
  for (let start = 0; start < profileWrites.length; start += BATCH_LIMIT) {
    const batch = db.batch();
    for (const [ref, data] of profileWrites.slice(start, start + BATCH_LIMIT)) batch.set(ref, data, { merge: true });
    await batch.commit();
  }
  log("");
  log(`Wrote ${writes.length} documents under estates/${estateId}/ and ${profileWrites.length} users/ profiles.`);

  const counts = await verifyMigration({ source, target: db, estateId, exclude, plan });
  log(`Count check passed: ${counts}`);
  return { estateId, plan, photoFailures };
}

/**
 * A re-run never removes anyone, so excluding someone an earlier run already
 * made a Member would silently leave them in. Refuse instead.
 */
async function refuseExcludedMembers(estateRef: DocumentReference, exclude: string[]) {
  if (exclude.length === 0) return;
  const snaps = await Promise.all(exclude.map((uid) => estateRef.collection("members").doc(uid).get()));
  const members = snaps.filter((s) => s.exists).map((s) => s.id);
  if (members.length === 0) return;
  throw new Error(
    `Refusing to run: --exclude'd ${members.join(", ")} ${members.length === 1 ? "is" : "are"} already a Member of ${estateRef.path} from an earlier run.\n` +
      `A re-run never removes anyone. First remove them in the app (Estate admin page, Members, Remove), which also deletes their Interests, ` +
      `or delete ${members.map((uid) => `${estateRef.path}/members/${uid}`).join(", ")} and their Interests in the Firebase console. Then re-run.`,
  );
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

/** Each Member's old users/{uid} doc, without isAdmin: their profile in the target database. */
function memberProfiles(old: OldData, plan: Plan): Map<string, Record<string, unknown>> {
  const byUid = new Map(old.users.map((u) => [u.uid, u]));
  const profiles = new Map<string, Record<string, unknown>>();
  for (const m of plan.members) {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { uid, isAdmin, ...profile } = byUid.get(m.uid) ?? { uid: m.uid };
    profiles.set(uid, profile);
  }
  return profiles;
}

function logDatabases({ source, target }: Databases, log: Log) {
  log(`Source: Firestore database "${source.databaseId}" (old top-level users, items, interests)`);
  log(`Target: Firestore database "${target.databaseId}" (estates/, users/ profiles)`);
  log("");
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

export interface VerifyOptions extends Databases {
  estateId: string;
  exclude: string[];
  /** Precomputed plan; otherwise planned from the old data now. */
  plan?: Plan;
  /** When given, also checks every old Storage photo still present was copied. */
  bucket?: Bucket;
}

/**
 * The count check, source against target. Every planned Member, Item and Interest
 * must exist in the target Estate, and every Member's profile in the target
 * users/; every old Interest must be either copied or explained as an orphan.
 * Throws on any unexplained loss. Returns a one-line summary.
 */
export async function verifyMigration(opts: VerifyOptions): Promise<string> {
  const { source, target: db, estateId, exclude, bucket } = opts;
  const old = await readOldData(source);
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
  const profiles = new Set((await db.collection("users").get()).docs.map((d) => d.id));
  missing("Member profiles (users/)", plan.members.map((m) => m.uid), profiles);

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

export interface DeleteOldOptions extends Databases {
  bucket: Bucket;
  dryRun: boolean;
  exclude: string[];
  log?: Log;
}

/**
 * After the cut-over is checked: deletes the old top-level users, items and
 * interests from the source database, and the public Storage items/ objects
 * (and any isAdmin left on target profiles). Refuses unless the target Estate
 * exists and passes the count check.
 */
export async function deleteOld(opts: DeleteOldOptions): Promise<void> {
  const { source, target, bucket, dryRun, exclude } = opts;
  const log = opts.log ?? console.log;
  logDatabases(opts, log);

  const estateRef = await findEstate(target);
  if (!estateRef) {
    throw new Error(`Refusing to delete: no Estate with slug "${ESTATE_SLUG}" exists in database "${target.databaseId}".`);
  }
  const counts = await verifyMigration({ source, target, estateId: estateRef.id, exclude, bucket });
  log(`Count check passed: ${counts}`);

  const [users, items, interests, admins] = await Promise.all([
    source.collection("users").listDocuments(),
    source.collection("items").listDocuments(),
    source.collection("interests").listDocuments(),
    target.collection("users").where("isAdmin", "in", [true, false]).get(),
  ]);
  const [files] = await bucket.getFiles({ prefix: "items/" });
  log(
    `To delete from "${source.databaseId}": ${users.length} users, ${items.length} items, ${interests.length} interests; ` +
      `${files.length} Storage objects under items/; isAdmin on ${admins.size} users in "${target.databaseId}"`,
  );
  if (dryRun) {
    log("Dry run: nothing deleted.");
    return;
  }

  const refs = [...users, ...items, ...interests];
  for (let start = 0; start < refs.length; start += BATCH_LIMIT) {
    const batch = source.batch();
    for (const ref of refs.slice(start, start + BATCH_LIMIT)) batch.delete(ref);
    await batch.commit();
  }
  for (let start = 0; start < admins.docs.length; start += BATCH_LIMIT) {
    const batch = target.batch();
    for (const d of admins.docs.slice(start, start + BATCH_LIMIT)) batch.update(d.ref, { isAdmin: FieldValue.delete() });
    await batch.commit();
  }
  await bucket.deleteFiles({ prefix: "items/", force: true });
  log("Old data deleted.");
}
