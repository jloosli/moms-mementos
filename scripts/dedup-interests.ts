/**
 * One-time script to remove duplicate interest records.
 *
 * Usage:
 *   npx tsx scripts/dedup-interests.ts
 *   npx tsx scripts/dedup-interests.ts --dry-run
 *
 * Firebase auth: uses Application Default Credentials
 *   Run `gcloud auth application-default login` first
 */

import { initializeApp, cert, type ServiceAccount } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import * as fs from "fs";
import { DATABASE_ID } from "./estates/databaseId";

const dryRun = process.argv.includes("--dry-run");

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

async function main() {
  const snap = await db.collection("interests").get();
  console.log(`Total interest documents: ${snap.size}`);

  const grouped = new Map<string, { id: string; createdAt?: { toMillis?: () => number } }[]>();
  for (const doc of snap.docs) {
    const data = doc.data();
    const key = `${data.userId}::${data.itemId}`;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push({ id: doc.id, createdAt: data.createdAt });
  }

  const toDelete: string[] = [];
  for (const [key, docs] of grouped) {
    if (docs.length <= 1) continue;
    docs.sort((a, b) => {
      const aTime = a.createdAt?.toMillis?.() ?? 0;
      const bTime = b.createdAt?.toMillis?.() ?? 0;
      return aTime - bTime;
    });
    const dupes = docs.slice(1);
    const [userId, itemId] = key.split("::");
    console.log(`  Duplicate: userId=${userId}, itemId=${itemId} — ${docs.length} docs, deleting ${dupes.length}`);
    toDelete.push(...dupes.map((d) => d.id));
  }

  console.log(`\nDuplicates to delete: ${toDelete.length}`);

  if (dryRun) {
    console.log("Dry run — no documents deleted.");
    return;
  }

  const batch = db.batch();
  for (const id of toDelete) {
    batch.delete(db.collection("interests").doc(id));
  }
  await batch.commit();
  console.log(`Deleted ${toDelete.length} duplicate interest documents.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
