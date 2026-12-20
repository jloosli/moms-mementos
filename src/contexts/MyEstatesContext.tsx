import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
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
  refresh: () => Promise<void>;
}

const MyEstatesContext = createContext<MyEstatesContextType>(null!);

// eslint-disable-next-line react-refresh/only-export-components
export function useMyEstates() {
  return useContext(MyEstatesContext);
}

/**
 * Loads "which Estates am I in?" once per sign-in. Anything that must happen
 * before a slug is resolved (accepting Invites) belongs in `load`.
 */
export function MyEstatesProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [estates, setEstates] = useState<MyEstate[]>([]);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (uid: string) => {
    try {
      // Invites must become member records before any slug is resolved.
      await httpsCallable(functions, "acceptInvites")().catch((err) =>
        console.warn("Could not accept Invites", err),
      );
      const mine = await fetchMyEstates(db, uid);
      setEstates(mine);
      setError(null);
    } catch (err) {
      setEstates([]);
      setError(err instanceof Error ? err.message : "Could not load your Estates");
    } finally {
      setLoadedFor(uid);
    }
  }, []);

  useEffect(() => {
    if (user) load(user.uid);
  }, [user, load]);

  const refresh = useCallback(async () => {
    if (user) await load(user.uid);
  }, [user, load]);

  const loading = !!user && loadedFor !== user.uid;

  return (
    <MyEstatesContext.Provider value={{ estates: user ? estates : [], loading, error, refresh }}>
      {children}
    </MyEstatesContext.Provider>
  );
}
