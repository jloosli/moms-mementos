import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  isSignInWithEmailLink,
  onAuthStateChanged,
  sendSignInLinkToEmail,
  signInWithEmailLink,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import { doc, setDoc, serverTimestamp } from "firebase/firestore";
import { auth, db, googleProvider } from "../lib/firebase";
import { emailLinkContinueUrl } from "../lib/returnPath";

// The address an emailed sign-in link was sent to, so opening the link in the
// same browser needn't ask for it again.
const EMAIL_FOR_SIGN_IN = "emailForSignIn";

interface AuthContextType {
  user: User | null;
  loading: boolean;
  signInWithGoogle: () => Promise<void>;
  /** Emails a passwordless sign-in link that returns to `from` once used. */
  sendSignInLink: (email: string, from?: string | null) => Promise<void>;
  /** Whether the current page was opened from an emailed sign-in link. */
  isSignInLink: () => boolean;
  /** The address the link was requested for in this browser, if known. */
  emailForSignInLink: () => string | null;
  completeSignInLink: (email: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>(null!);

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setLoading(false);
      if (firebaseUser) {
        // users/{uid} is a profile only; roles live on Estate member records.
        setDoc(
          doc(db, "users", firebaseUser.uid),
          {
            email: firebaseUser.email || "",
            displayName: firebaseUser.displayName || "",
            lastLogin: serverTimestamp(),
          },
          { merge: true }
        ).catch((err) => console.warn("Could not update profile", err));
      }
    });
    return unsubscribe;
  }, []);

  async function signInWithGoogle() {
    await signInWithPopup(auth, googleProvider);
  }

  async function sendSignInLink(email: string, from?: string | null) {
    await sendSignInLinkToEmail(auth, email, {
      url: emailLinkContinueUrl(window.location.origin, from),
      handleCodeInApp: true,
    });
    window.localStorage.setItem(EMAIL_FOR_SIGN_IN, email);
  }

  function isSignInLink() {
    return isSignInWithEmailLink(auth, window.location.href);
  }

  function emailForSignInLink() {
    return window.localStorage.getItem(EMAIL_FOR_SIGN_IN);
  }

  async function completeSignInLink(email: string) {
    await signInWithEmailLink(auth, email, window.location.href);
    window.localStorage.removeItem(EMAIL_FOR_SIGN_IN);
  }

  async function logout() {
    await signOut(auth);
  }

  return (
    <AuthContext.Provider value={{
        user,
        loading,
        signInWithGoogle,
        sendSignInLink,
        isSignInLink,
        emailForSignInLink,
        completeSignInLink,
        logout,
      }}>
      {children}
    </AuthContext.Provider>
  );
}
