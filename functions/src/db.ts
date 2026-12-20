import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

import { DATABASE_ID } from "./databaseId";

const app = initializeApp();
// The functions' single Firestore instance.
export const db = getFirestore(app, DATABASE_ID);
