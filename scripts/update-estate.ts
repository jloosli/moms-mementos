/**
 * Renames or re-slugs an Estate, or adds an Estate Admin Invite (Operator only).
 * A new slug gets the same format and uniqueness checks as create-estate; old
 * slugs aren't redirected. --admin is the fix for an Estate with no Estate
 * Admins: it adds an Invite and prints the invite message.
 *
 * Usage:
 *   npx tsx scripts/update-estate.ts --estate <slug> [--name "…"] [--new-slug <slug>] [--admin <email> ...] [--dry-run]
 *
 * --estate   the Estate's current slug
 * --admin    repeatable
 * --app-url  base URL for the link in the invite message (default https://moms-mementos.web.app)
 * --dry-run  checks everything and prints what it would do; writes nothing
 *
 * Auth: Application Default Credentials (`gcloud auth application-default login`)
 * or GOOGLE_APPLICATION_CREDENTIALS. Against the emulators, also set
 * FIRESTORE_EMULATOR_HOST, FIREBASE_STORAGE_EMULATOR_HOST and
 * GCLOUD_PROJECT=demo-moms-mementos.
 */
import { updateEstate } from "./estates/ops";
import { initAdmin, parseFlags, runMain } from "./estates/admin";

const USAGE = 'Usage: npx tsx scripts/update-estate.ts --estate <slug> [--name "…"] [--new-slug <slug>] [--admin <email>] [--dry-run]';
const flags = parseFlags(
  {
    estate: { type: "string" },
    name: { type: "string" },
    "new-slug": { type: "string" },
    admin: { type: "string", multiple: true },
    "app-url": { type: "string" },
    "dry-run": { type: "boolean" },
  },
  USAGE,
);
if (!flags.estate) {
  console.error(USAGE);
  process.exit(1);
}

runMain(async () => {
  const { db } = initAdmin();
  await updateEstate({
    db,
    estate: flags.estate!,
    name: flags.name,
    newSlug: flags["new-slug"],
    admins: flags.admin ?? [],
    dryRun: Boolean(flags["dry-run"]),
    appUrl: flags["app-url"],
  });
});
