/**
 * Deletes an Estate and everything under estates/{id}/ in Firestore and
 * Storage (Operator only). Run it only when an Estate Admin asks, and tell them
 * to download the CSV first.
 *
 * The Operator types the slug to confirm. Unless --no-backup is given, a local
 * backup is written and checked first: firestore.json (every doc under the
 * Estate, keyed by path) and storage/ (every photo under estates/{id}/).
 * Nothing is deleted if the confirmation doesn't match or the backup fails.
 *
 * Usage:
 *   npx tsx scripts/delete-estate.ts --estate <slug> [--backup-dir <dir>] [--no-backup] [--dry-run]
 *
 * --backup-dir  where to write the backup (default backups/estate-<slug>-<timestamp>; must not exist)
 * --no-backup   skip the backup
 * --dry-run     prints what it would back up and delete; writes and deletes nothing
 *
 * Auth: Application Default Credentials (`gcloud auth application-default login`)
 * or GOOGLE_APPLICATION_CREDENTIALS. Against the emulators, also set
 * FIRESTORE_EMULATOR_HOST, FIREBASE_STORAGE_EMULATOR_HOST and
 * GCLOUD_PROJECT=demo-moms-mementos.
 */
import * as readline from "node:readline/promises";
import { deleteEstate } from "./estates/ops";
import { initAdmin, parseFlags, runMain } from "./estates/admin";

const USAGE = "Usage: npx tsx scripts/delete-estate.ts --estate <slug> [--backup-dir <dir>] [--no-backup] [--dry-run]";
const flags = parseFlags(
  {
    estate: { type: "string" },
    "backup-dir": { type: "string" },
    "no-backup": { type: "boolean" },
    "dry-run": { type: "boolean" },
  },
  USAGE,
);
if (!flags.estate) {
  console.error(USAGE);
  process.exit(1);
}

runMain(async () => {
  const slug = flags.estate!;
  const dryRun = Boolean(flags["dry-run"]);
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupDir = flags["no-backup"] ? null : (flags["backup-dir"] ?? `backups/estate-${slug}-${stamp}`);
  let confirmation = slug;
  if (!dryRun) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    confirmation = await rl.question(
      `This deletes the Estate "${slug}" and everything in it${backupDir ? `, after a backup to ${backupDir}` : ", with NO backup"}.\nType the slug to confirm: `,
    );
    rl.close();
  }
  const { db, bucket } = initAdmin();
  await deleteEstate({ db, bucket, estate: slug, confirmation, backupDir, dryRun });
});
