/**
 * One-time script to remove duplicate interest records from the LEGACY top-level
 * interests collection, in the pre-Estate database literally named "default" (not
 * "(default)"). Estate Interests can't be duplicated (their ID is {uid}_{itemId}),
 * so this is only useful before scripts/migrate-to-estates runs.
 *
 * Usage:
 *   npx tsx scripts/dedup-interests.ts
 *   npx tsx scripts/dedup-interests.ts --dry-run
 *
 * Firebase auth: uses Application Default Credentials
 *   Run `gcloud auth application-default login` first
 */

import { initAdmin } from "./estates/admin";
import { LEGACY_DATABASE_ID } from "./estates/databaseId";

const dryRun = process.argv.includes("--dry-run");

const { db } = initAdmin(LEGACY_DATABASE_ID);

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
