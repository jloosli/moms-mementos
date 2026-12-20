import { useEffect, useState } from "react";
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
  const { estates, loading, error } = useMyEstates();
  const resolved = resolveEstate(estates, slug);

  if (loading) return <LoadingScreen />;
  if (error) return <ErrorScreen message={error} />;
  if (!resolved) return <NoAccessScreen />;
  return <LiveEstate key={resolved.id} estate={resolved} />;
}

function LiveEstate({ estate }: { estate: MyEstate }) {
  // Keep name, welcome note and the Interests switch live.
  const [live, setLive] = useState<Partial<MyEstate>>({});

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

  const context: EstateOutletContext = { estate: { ...estate, ...live } };
  return <Outlet context={context} />;
}
