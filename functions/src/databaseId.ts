/**
 * The Firestore database ID Cloud Functions (and their emulator tests) use: "(default)", where the security rules
 * deploy and where Storage rules' firestore.get() reads. (Before the Estates
 * cut-over, production data lived in a second database literally named "default";
 * scripts/migrate-to-estates moves it here.)
 */
export const DATABASE_ID = "(default)";
