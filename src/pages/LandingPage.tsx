import { Navigate } from "react-router-dom";
import { useMyEstates } from "../contexts/MyEstatesContext";
import { chooseLanding } from "../lib/estates";
import { getLastEstateSlug } from "../lib/lastEstate";
import { ErrorScreen, LoadingScreen, NoEstatesScreen } from "../components/Screens";

/** `/` after sign-in: no Estates, the only one, the last-used one, or the picker. */
export default function LandingPage() {
  const { estates, loading, error, refresh } = useMyEstates();
  if (loading) return <LoadingScreen />;
  if (error) return <ErrorScreen message={error} onRetry={refresh} />;

  const landing = chooseLanding(estates, getLastEstateSlug());
  switch (landing.kind) {
    case "none":
      return <NoEstatesScreen />;
    case "estate":
      return <Navigate to={`/e/${landing.slug}/`} replace />;
    case "picker":
      return <Navigate to="/estates" replace />;
  }
}
