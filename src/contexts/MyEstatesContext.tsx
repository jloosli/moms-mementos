import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { User } from "firebase/auth";
import { httpsCallable } from "firebase/functions";
import { db, functions } from "../lib/firebase";
import { fetchMyEstates } from "../lib/estateData";
import type { MyEstate } from "../lib/estates";
import { useAuth } from "./AuthContext";

interface MyEstatesContextType {
  /** The signed-in person's Estates, sorted by name. */
  estates: MyEstate[];
  loading: boolean;
  error: string | null;
  /** Loads again (also the Retry after an error). */
  refresh: () => Promise<void>;
}

const MyEstatesContext = createContext<MyEstatesContextType>(null!);

// eslint-disable-next-line react-refresh/only-export-components
export function useMyEstates() {
  return useContext(MyEstatesContext);
}

/** What one load found, for the sign-in it was made for. */
interface Loaded {
  user: User;
  estates: MyEstate[];
  error: string | null;
}

const message = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback);

/**
 * Loads "which Estates am I in?" once per sign-in. Anything that must happen
 * before a slug is resolved (accepting Invites) belongs in `load`.
 *
 * Results are kept per sign-in (the User object), so signing out drops them
 * and a load still running for an earlier sign-in, or overtaken by a newer
 * load, is discarded.
 */
export function MyEstatesProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const generation = useRef(0);

  const load = useCallback(async (forUser: User) => {
    const gen = ++generation.current;
    const finish = (estates: MyEstate[], error: string | null) => {
      if (gen === generation.current) setLoaded({ user: forUser, estates, error });
    };
    try {
      // Invites must become member records before any slug is resolved.
      await httpsCallable(functions, "acceptInvites")();
    } catch (err) {
      finish([], `Could not accept your Invites: ${message(err, "unknown error")}`);
      return;
    }
    try {
      finish(await fetchMyEstates(db, forUser.uid), null);
    } catch (err) {
      finish([], message(err, "Could not load your Estates"));
    }
  }, []);

  useEffect(() => {
    if (user) load(user);
    else generation.current++; // Signed out: discard any load still running.
  }, [user, load]);

  const refresh = useCallback(async () => {
    if (user) await load(user);
  }, [user, load]);

  const mine = user && loaded?.user === user ? loaded : null;

  return (
    <MyEstatesContext.Provider
      value={{ estates: mine?.estates ?? [], loading: !!user && !mine, error: mine?.error ?? null, refresh }}
    >
      {children}
    </MyEstatesContext.Provider>
  );
}
