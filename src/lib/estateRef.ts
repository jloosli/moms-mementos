import type { Firestore } from "firebase/firestore";

/** One Estate in a Firestore database: where its subcollections live. Pass the app's shared db. */
export interface EstateRef {
  db: Firestore;
  estateId: string;
}
