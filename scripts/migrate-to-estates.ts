/**
 * One-off migration of Portia's original (pre-Estate) data into the "Portia Loosli"
 * Estate (slug portia). Safe to re-run: fixed IDs, upserts.
 *
 * Two Firestore databases:
 *   SOURCE "default"   (literally named "default"): the old top-level users, items
 *                      and interests. Read only, until --delete-old.
 *   TARGET "(default)": the Estate under estates/{id}/, plus each Member's
 *                      users/{uid} profile (copied without isAdmin). Nothing else
 *                      uses (default) before the cut-over, so a real run is safe
 *                      ahead of it.
 * Storage photos are copied to estates/{id}/items/... in the same bucket.
 *
 * Usage:
 *   npx tsx scripts/migrate-to-estates.ts --dry-run [--exclude <uid> ...]
 *   npx tsx scripts/migrate-to-estates.ts [--exclude <uid> ...]
 *
 *   # Only after the cut-over is checked. Pass the same --exclude list:
 *   npx tsx scripts/migrate-to-estates.ts --delete-old --dry-run [--exclude <uid> ...]
 *   npx tsx scripts/migrate-to-estates.ts --delete-old [--exclude <uid> ...]
 *
 * --exclude <uid>  (repeatable) leaves a stranger out of the Members; their
 *                  Interests are reported as orphans. The dry run lists every
 *                  user that will become a Member, with their role. A re-run
 *                  refuses to exclude someone an earlier run already made a
 *                  Member (remove them in the app first).
 * --delete-old     deletes the old top-level users, items and interests from the
 *                  SOURCE database, and the public Storage items/ objects.
 *                  Refuses unless the TARGET Estate exists and its counts match
 *                  the source. Afterwards the empty "default" database can be
 *                  deleted in the Firebase console.
 *
 * Firebase auth: uses Application Default Credentials
 *   Run `gcloud auth application-default login` first
 *   OR set GOOGLE_APPLICATION_CREDENTIALS to a service account key file
 * Emulators: see scripts/estates/admin.ts.
 */

import { initAdmin, openFirestore, runMain } from "./estates/admin";
import { DATABASE_ID, LEGACY_DATABASE_ID } from "./estates/databaseId";
import { deleteOld, migrate } from "./migrate-to-estates/run";

const SOURCE_DATABASE_ID = LEGACY_DATABASE_ID;
const TARGET_DATABASE_ID = DATABASE_ID;

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const deleteOldData = args.includes("--delete-old");
const exclude: string[] = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] !== "--exclude") continue;
  const uid = args[i + 1];
  if (!uid || uid.startsWith("--")) {
    console.error("--exclude needs a uid");
    process.exit(1);
  }
  exclude.push(uid);
}

const { app, db: target, bucket } = initAdmin(TARGET_DATABASE_ID);
const source = openFirestore(app, SOURCE_DATABASE_ID);

runMain(async () => {
  if (deleteOldData) {
    await deleteOld({ source, target, bucket, dryRun, exclude });
  } else {
    await migrate({ source, target, bucket, dryRun, exclude });
  }
});
