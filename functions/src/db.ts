import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const app = initializeApp();
// The one place Cloud Functions name the Firestore database. Production data
// is in a database literally named "default", like the app and scripts use.
export const db = getFirestore(app, "default");
