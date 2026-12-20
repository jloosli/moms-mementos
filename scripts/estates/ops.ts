/**
 * The logic behind the Operator scripts (scripts/create-estate.ts,
 * update-estate.ts, delete-estate.ts). Each takes its Admin SDK handles, so
 * the emulator tests drive it directly.
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { FieldValue, type DocumentReference, type Firestore, type Transaction } from "firebase-admin/firestore";
import { inviteMessage, slugError } from "./slug";

type Log = (line: string) => void;
type Bucket = ReturnType<ReturnType<typeof import("firebase-admin/storage").getStorage>["bucket"]>;

export interface CreateEstateOptions {
  db: Firestore;
  name: string;
  slug: string;
  admins: string[];
  dryRun: boolean;
  appUrl?: string;
  log?: Log;
}

/** Throws a clear error for a badly formed slug. */
function assertSlugFormat(slug: string) {
  const error = slugError(slug);
  if (error) throw new Error(error);
}

function normaliseAdmins(admins: string[], required: boolean): string[] {
  if (required && admins.length === 0) throw new Error("Give at least one --admin <email>.");
  const emails = admins.map((a) => a.trim().toLowerCase());
  for (const [i, email] of emails.entries()) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error(`"${admins[i]}" doesn't look like an email address.`);
  }
  return [...new Set(emails)];
}

/** Throws if another Estate (not `except`) already uses the slug. Reads inside `tx` when given. */
async function assertSlugFree(db: Firestore, slug: string, tx?: Transaction, except?: string) {
  const query = db.collection("estates").where("slug", "==", slug);
  const snap = tx ? await tx.get(query) : await query.get();
  if (snap.docs.some((d) => d.id !== except)) throw new Error(`The slug "${slug}" is already taken by another Estate.`);
}

function setInvites(tx: Transaction, estateRef: DocumentReference, emails: string[]) {
  for (const email of emails) {
    tx.set(estateRef.collection("invites").doc(email), {
      email,
      role: "estateAdmin",
      invitedBy: "operator",
      createdAt: FieldValue.serverTimestamp(),
    });
  }
}

function printInvites(log: Log, name: string, slug: string, emails: string[], appUrl?: string) {
  if (emails.length === 0) return;
  log("");
  log(`Send this to ${emails.join(", ")}:`);
  log("");
  log(inviteMessage({ estateName: name, slug, appUrl }));
}

export async function createEstate(opts: CreateEstateOptions): Promise<{ estateId: string }> {
  const { db, name, slug, dryRun } = opts;
  const log = opts.log ?? console.log;
  if (!name.trim()) throw new Error("Give the Estate a --name.");
  assertSlugFormat(slug);
  const admins = normaliseAdmins(opts.admins, true);
  const estateRef = db.collection("estates").doc();

  // Checked here too so a taken slug fails fast, without opening a transaction.
  await assertSlugFree(db, slug);
  if (dryRun) {
    log(`Would create Estate "${name}" (slug ${slug}) with Estate Admin Invites for: ${admins.join(", ")}`);
    log("Dry run: nothing written.");
    printInvites(log, name, slug, admins, opts.appUrl);
    return { estateId: estateRef.id };
  }

  await db.runTransaction(async (tx) => {
    await assertSlugFree(db, slug, tx);
    tx.create(estateRef, {
      name: name.trim(),
      slug,
      interestsOpen: true,
      itemCounter: 0,
      createdAt: FieldValue.serverTimestamp(),
    });
    setInvites(tx, estateRef, admins);
  });
  log(`Created Estate "${name}" (slug ${slug}) at estates/${estateRef.id}, with Estate Admin Invites for: ${admins.join(", ")}`);
  printInvites(log, name, slug, admins, opts.appUrl);
  return { estateId: estateRef.id };
}

/** The Estate doc with this slug; throws a clear error when there's none. */
export async function findEstateBySlug(db: Firestore, slug: string): Promise<DocumentReference> {
  const snap = await db.collection("estates").where("slug", "==", slug).limit(2).get();
  if (snap.empty) throw new Error(`No Estate with slug "${slug}".`);
  if (snap.size > 1) throw new Error(`More than one Estate has slug "${slug}"; fix that by hand first.`);
  return snap.docs[0].ref;
}

export interface UpdateEstateOptions {
  db: Firestore;
  /** Current slug. */
  estate: string;
  name?: string;
  newSlug?: string;
  admins: string[];
  dryRun: boolean;
  appUrl?: string;
  log?: Log;
}

export async function updateEstate(opts: UpdateEstateOptions): Promise<{ estateId: string }> {
  const { db, newSlug, dryRun } = opts;
  const log = opts.log ?? console.log;
  const name = opts.name?.trim();
  if (opts.name !== undefined && !name) throw new Error("--name can't be empty.");
  if (newSlug !== undefined) assertSlugFormat(newSlug);
  const admins = normaliseAdmins(opts.admins, false);
  if (name === undefined && newSlug === undefined && admins.length === 0) {
    throw new Error("Nothing to change: give --name, --new-slug or --admin.");
  }
  const estateRef = await findEstateBySlug(db, opts.estate);
  // Checked here too so a taken slug fails fast, without opening a transaction.
  if (newSlug !== undefined && newSlug !== opts.estate) await assertSlugFree(db, newSlug, undefined, estateRef.id);

  const run = async (tx?: Transaction) => {
    const snap = tx ? await tx.get(estateRef) : await estateRef.get();
    if (!snap.exists) throw new Error(`Estate estates/${estateRef.id} disappeared.`);
    if (newSlug !== undefined && newSlug !== snap.data()!.slug) await assertSlugFree(db, newSlug, tx, estateRef.id);
    const changes: Record<string, string> = {};
    if (name !== undefined) changes.name = name;
    if (newSlug !== undefined) changes.slug = newSlug;
    if (tx) {
      if (Object.keys(changes).length) tx.update(estateRef, changes);
      setInvites(tx, estateRef, admins);
    }
    return { ...(snap.data() as { name: string; slug: string }), ...changes };
  };

  const after = dryRun ? await run() : await db.runTransaction(run);
  const verb = dryRun ? "Would update" : "Updated";
  if (name !== undefined) log(`${verb} name: "${name}"`);
  if (newSlug !== undefined) log(`${verb} slug: ${opts.estate} -> ${newSlug} (the old slug isn't redirected)`);
  if (admins.length) log(`${dryRun ? "Would add" : "Added"} Estate Admin Invites for: ${admins.join(", ")}`);
  if (dryRun) log("Dry run: nothing written.");
  printInvites(log, after.name, after.slug, admins, opts.appUrl);
  return { estateId: estateRef.id };
}

/** Every doc at or below `ref`, keyed by path. */
async function collectDocs(ref: DocumentReference, into: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
  const snap = await ref.get();
  if (snap.exists) into[ref.path] = snap.data();
  for (const col of await ref.listCollections()) {
    for (const child of await col.listDocuments()) await collectDocs(child, into);
  }
  return into;
}

export interface DeleteEstateOptions {
  db: Firestore;
  bucket: Bucket;
  /** Slug of the Estate to delete. */
  estate: string;
  /** What the Operator typed to confirm; must equal the slug. */
  confirmation: string;
  /** Where to write the local backup, or null for --no-backup. Must not exist yet. */
  backupDir: string | null;
  dryRun: boolean;
  log?: Log;
}

/**
 * Backs up, then deletes, everything under estates/{id}/ in Firestore and
 * Storage. Nothing is deleted unless the confirmation matches and the backup
 * (when asked for) was written and checked.
 */
export async function deleteEstate(opts: DeleteEstateOptions): Promise<{ estateId: string }> {
  const { db, bucket, estate, backupDir, dryRun } = opts;
  const log = opts.log ?? console.log;
  if (opts.confirmation.trim() !== estate) {
    throw new Error(`Confirmation "${opts.confirmation.trim()}" didn't match the slug "${estate}". Nothing deleted.`);
  }
  const estateRef = await findEstateBySlug(db, estate);
  const prefix = `estates/${estateRef.id}/`;
  const docs = await collectDocs(estateRef);
  const [files] = await bucket.getFiles({ prefix });
  log(`Estate "${(docs[estateRef.path] as { name?: string })?.name}" (slug ${estate}) at estates/${estateRef.id}: ${Object.keys(docs).length} docs, ${files.length} photos`);

  if (dryRun) {
    log(backupDir ? `Would back up to ${backupDir}, then delete them.` : "Would delete them, with no backup.");
    log("Dry run: nothing written or deleted.");
    return { estateId: estateRef.id };
  }

  if (backupDir) {
    if (fs.existsSync(backupDir)) throw new Error(`Backup folder ${backupDir} already exists. Nothing deleted.`);
    fs.mkdirSync(path.join(backupDir, "storage"), { recursive: true });
    fs.writeFileSync(path.join(backupDir, "firestore.json"), JSON.stringify(docs, null, 2));
    for (const f of files) {
      const dest = path.join(backupDir, "storage", f.name);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      await f.download({ destination: dest });
    }
    const written = JSON.parse(fs.readFileSync(path.join(backupDir, "firestore.json"), "utf8"));
    const missing = [
      ...Object.keys(docs).filter((p) => !(p in written)),
      ...files.map((f) => f.name).filter((name) => !fs.existsSync(path.join(backupDir, "storage", name))),
    ];
    if (missing.length) throw new Error(`Backup is incomplete (${missing.join(", ")}). Nothing deleted.`);
    log(`Backed up ${Object.keys(docs).length} docs and ${files.length} photos to ${backupDir}`);
  }

  await db.recursiveDelete(estateRef);
  await bucket.deleteFiles({ prefix, force: true });
  log(`Deleted estates/${estateRef.id} and everything under it in Firestore and Storage.`);
  return { estateId: estateRef.id };
}
