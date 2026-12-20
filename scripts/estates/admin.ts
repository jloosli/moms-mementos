/**
 * Admin SDK setup and argument parsing shared by the Operator scripts.
 *
 * Production: Application Default Credentials (`gcloud auth application-default login`)
 * or GOOGLE_APPLICATION_CREDENTIALS pointing at a service account key file.
 * Emulators: set FIRESTORE_EMULATOR_HOST and FIREBASE_STORAGE_EMULATOR_HOST, plus
 * GCLOUD_PROJECT=demo-moms-mementos (and STORAGE_BUCKET if the bucket differs).
 */
import { initializeApp, cert, type ServiceAccount } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import * as fs from "node:fs";
import { parseArgs, type ParseArgsConfig } from "node:util";

export function initAdmin() {
  const projectId = process.env.GCLOUD_PROJECT ?? "moms-mementos";
  const config: { projectId: string; credential?: ReturnType<typeof cert> } = { projectId };
  const serviceAccountPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (serviceAccountPath && fs.existsSync(serviceAccountPath)) {
    config.credential = cert(JSON.parse(fs.readFileSync(serviceAccountPath, "utf8")) as ServiceAccount);
  }
  const app = initializeApp(config);
  // The production database ID is literally "default", as in the other scripts.
  const db = getFirestore(app, "default");
  db.settings({ preferRest: true });
  const bucket = getStorage(app).bucket(process.env.STORAGE_BUCKET ?? `${projectId}.firebasestorage.app`);
  return { db, bucket };
}

/** Parses argv with node:util, printing `usage` and exiting on unknown flags. */
export function parseFlags<T extends NonNullable<ParseArgsConfig["options"]>>(options: T, usage: string) {
  try {
    return parseArgs({ args: process.argv.slice(2), options, strict: true, allowPositionals: false }).values;
  } catch (err) {
    console.error(err instanceof Error ? err.message : err);
    console.error(usage);
    process.exit(1);
  }
}

export function runMain(main: () => Promise<unknown>) {
  // Sets exitCode rather than calling process.exit, so a failed transaction's
  // rollback reaches Firestore before the process ends.
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  });
}
