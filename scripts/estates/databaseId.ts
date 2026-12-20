/**
 * The Firestore database ID the Operator scripts (and their emulator tests) use: "(default)", where the security rules
 * deploy and where Storage rules' firestore.get() reads. (Before the Estates
 * cut-over, production data lived in a second database literally named "default";
 * scripts/migrate-to-estates moves it here.)
 */
export const DATABASE_ID = "(default)";

/**
 * The legacy database literally named "default", holding the pre-Estate top-level
 * users, items and interests. Only scripts/migrate-to-estates (as its source) and
 * scripts/dedup-interests read it. Delete it once the cut-over is done.
 */
export const LEGACY_DATABASE_ID = "default";
