/**
 * One-off migration of Portia's original (pre-Estate) data into the "Portia Loosli"
 * Estate (slug portia), under estates/{id}/. Safe to re-run: fixed IDs, upserts.
 * Writes only under estates/ (and Storage estates/), which the current app ignores.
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
 *                  user that will become a Member, with their role.
 * --delete-old     deletes top-level items and interests, the public Storage
 *                  items/ objects, and users.isAdmin. Refuses unless the Estate
 *                  exists and its counts match.
 *
 * Firebase auth: uses Application Default Credentials
 *   Run `gcloud auth application-default login` first
 *   OR set GOOGLE_APPLICATION_CREDENTIALS to a service account key file
 */

import { initializeApp, cert, type ServiceAccount } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import * as fs from "fs";
import { deleteOld, migrate } from "./migrate-to-estates/run";
import { DATABASE_ID } from "./estates/databaseId";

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

const serviceAccountPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
const firebaseConfig: { projectId: string; credential?: ReturnType<typeof cert> } = {
  projectId: "moms-mementos",
};
if (serviceAccountPath && fs.existsSync(serviceAccountPath)) {
  const sa = JSON.parse(fs.readFileSync(serviceAccountPath, "utf8"));
  firebaseConfig.credential = cert(sa as ServiceAccount);
}

const app = initializeApp(firebaseConfig);
const db = getFirestore(app, DATABASE_ID);
db.settings({ preferRest: true });
const bucket = getStorage(app).bucket("moms-mementos.firebasestorage.app");

async function main() {
  if (deleteOldData) {
    await deleteOld({ db, bucket, dryRun, exclude });
  } else {
    await migrate({ db, bucket, dryRun, exclude });
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
