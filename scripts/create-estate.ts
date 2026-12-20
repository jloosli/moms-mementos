/**
 * Creates a new Estate (Operator only). Checks the slug's format and that it's
 * unique in the same transaction that creates the Estate doc (empty Item
 * counter, Interests open, no lists or groups), adds an Estate Admin Invite at
 * invites/{lowercased email} for each --admin, and prints the invite message
 * with the /e/{slug} link for the Operator to send.
 *
 * Usage:
 *   npx tsx scripts/create-estate.ts --name "Smith Family" --slug smith --admin ann@example.com [--admin bob@example.com] [--dry-run]
 *
 * --slug     lowercase letters, digits and hyphens
 * --admin    repeatable; at least one
 * --app-url  base URL for the link in the invite message (default https://moms-mementos.web.app)
 * --dry-run  checks everything and prints what it would do; writes nothing
 *
 * Auth: Application Default Credentials (`gcloud auth application-default login`)
 * or GOOGLE_APPLICATION_CREDENTIALS. Against the emulators, also set
 * FIRESTORE_EMULATOR_HOST, FIREBASE_STORAGE_EMULATOR_HOST and
 * GCLOUD_PROJECT=demo-moms-mementos.
 */
import { createEstate } from "./estates/ops";
import { initAdmin, parseFlags, runMain } from "./estates/admin";

const USAGE = 'Usage: npx tsx scripts/create-estate.ts --name "…" --slug <slug> --admin <email> [--admin <email>] [--dry-run]';
const flags = parseFlags(
  {
    name: { type: "string" },
    slug: { type: "string" },
    admin: { type: "string", multiple: true },
    "app-url": { type: "string" },
    "dry-run": { type: "boolean" },
  },
  USAGE,
);
if (!flags.name || !flags.slug) {
  console.error(USAGE);
  process.exit(1);
}

runMain(async () => {
  const { db } = initAdmin();
  await createEstate({
    db,
    name: flags.name!,
    slug: flags.slug!,
    admins: flags.admin ?? [],
    dryRun: Boolean(flags["dry-run"]),
    appUrl: flags["app-url"],
  });
});
