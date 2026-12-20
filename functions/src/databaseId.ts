/**
 * The Firestore database ID Cloud Functions (and their emulator tests) use: the one place it is named, so moving
 * between the database literally named "default" (where production data is
 * now) and "(default)" is a one-line change.
 */
export const DATABASE_ID = "default";
