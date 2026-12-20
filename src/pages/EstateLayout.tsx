import { useEffect, useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { watchMyMembership, type Membership } from "../lib/memberData";
import { Outlet, useOutletContext, useParams } from "react-router-dom";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../lib/firebase";
import { resolveEstate, type MyEstate } from "../lib/estates";
import { setLastEstateSlug } from "../lib/lastEstate";
import { useMyEstates } from "../contexts/MyEstatesContext";
import { ErrorScreen, LoadingScreen, NoAccessScreen } from "../components/Screens";

interface EstateOutletContext {
  estate: MyEstate;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useCurrentEstate(): MyEstate {
  return useOutletContext<EstateOutletContext>().estate;
}

/**
 * /e/:slug. The current Estate comes only from the URL, resolved from the
 * person's own Estates; anything else gets the shared no-access screen.
 */
export default function EstateLayout() {
  const { slug = "" } = useParams();
  const { estates, loading, error, refresh } = useMyEstates();
  const { user } = useAuth();
  const resolved = resolveEstate(estates, slug);

  if (loading) return <LoadingScreen />;
  if (error) return <ErrorScreen message={error} onRetry={refresh} />;
  if (!resolved) return <NoAccessScreen />;
  return <LiveEstate key={resolved.id} estate={resolved} uid={user?.uid ?? ""} />;
}

function LiveEstate({ estate, uid }: { estate: MyEstate; uid: string }) {
  // Keep name, welcome note and the Interests switch live.
  const [live, setLive] = useState<Partial<MyEstate>>({});
  // And the person's own membership: a role change shows at once, and a
  // Member removed while signed in gets the no-access screen.
  // undefined until the first snapshot: child routes (e.g. the admin page's
  // role guard) wait for it rather than act on the cached role.
  const [membership, setMembership] = useState<Membership | null | undefined>(undefined);
  const [membershipError, setMembershipError] = useState<string | null>(null);
  const { refresh } = useMyEstates();

  useEffect(
    () =>
      watchMyMembership(
        { db, estateId: estate.id },
        uid,
        (m) => {
          setMembership(m);
          setMembershipError(null);
        },
        (err) => {
          console.error("Could not watch the membership", err);
          setMembershipError(err.message || "Could not load your membership");
        }
      ),
    [estate.id, uid]
  );

  useEffect(() => {
    // Gone: reload "my Estates" so the picker and header drop this one.
    if (membership === null) refresh();
  }, [membership, refresh]);

  useEffect(() => {
    setLastEstateSlug(estate.slug);
  }, [estate.slug]);

  useEffect(
    () =>
      onSnapshot(
        doc(db, "estates", estate.id),
        (snap) => {
          const data = snap.data();
          if (!data) return;
          setLive({
            name: String(data.name ?? estate.name),
            interestsOpen: data.interestsOpen !== false,
            welcomeNote: typeof data.welcomeNote === "string" ? data.welcomeNote : "",
          });
        },
        (err) => console.error("Could not watch the Estate", err)
      ),
    [estate.id, estate.name]
  );

  if (membership === null) return <NoAccessScreen />;
  if (membership === undefined) {
    return membershipError ? <ErrorScreen message={membershipError} /> : <LoadingScreen />;
  }
  const context: EstateOutletContext = {
    estate: { ...estate, ...live, role: membership.role, familyGroupId: membership.familyGroupId },
  };
  return <Outlet context={context} />;
}
