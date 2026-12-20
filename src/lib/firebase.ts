import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, GoogleAuthProvider } from "firebase/auth";
import { connectFirestoreEmulator, initializeFirestore } from "firebase/firestore";
import { connectFunctionsEmulator, getFunctions } from "firebase/functions";
import { connectStorageEmulator, getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: "AIzaSyArsjlORQY16tdZO8OaPemCMt5r9o7-r3A",
  authDomain: "moms-mementos.firebaseapp.com",
  projectId: "moms-mementos",
  storageBucket: "moms-mementos.firebasestorage.app",
  messagingSenderId: "713323110976",
  appId: "1:713323110976:web:b9179dc7890b32d23cf5a5",
};

/**
 * The Firestore database ID the app uses: "(default)", where the security rules
 * deploy. (Before the Estates cut-over, production data lived in a second
 * database literally named "default"; scripts/migrate-to-estates moves it here.)
 */
export const DATABASE_ID = "(default)";

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = initializeFirestore(app, {}, DATABASE_ID);
export const googleProvider = new GoogleAuthProvider();
export const functions = getFunctions(app);
export const storage = getStorage(app);

// `VITE_USE_EMULATORS=true npm run dev` runs the app against local emulators
// on their default ports, e.g. with data seeded by scripts/migrate-to-estates.
if (import.meta.env.VITE_USE_EMULATORS === "true") {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
  connectStorageEmulator(storage, "127.0.0.1", 9199);
  connectFunctionsEmulator(functions, "127.0.0.1", 5001);
}
