import { useMemo } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import Header from "../../components/Header";
import { AdminSidebar, AdminTabBar } from "../../components/admin/AdminNav";
import { AddItemFab } from "../../components/admin/AddItemFab";
import { showsAddItemButton } from "../../lib/addItemFlow";
import { useCurrentEstate } from "../EstateLayout";
import { useEstateInterests, useEstateItems, useEstateLists, useFamilyGroups } from "../../lib/estateHooks";
import { groupInterestsByItem } from "../../lib/adminInterests";
import { adminAreaPath, adminAreaSummaries, landingArea } from "../../lib/adminAreas";
import { useMembersAndInvites } from "../../lib/memberHooks";
import { interestCountsByUid } from "../../lib/members";
import type { AdminData, AdminPeople } from "./adminContext";

/** /e/:slug/admin/* — Estate Admins only; others go back to the gallery. */
export default function AdminLayout() {
  const estate = useCurrentEstate();
  if (estate.role !== "estateAdmin") {
    return <Navigate to={`/e/${estate.slug}/`} replace />;
  }
  return <AdminShell />;
}

function AdminShell() {
  const estate = useCurrentEstate();
  const { pathname } = useLocation();
  const { items, loading: itemsLoading } = useEstateItems(estate.id);
  const lists = useEstateLists(estate.id);
  const interests = useEstateInterests(estate.id);
  const groups = useFamilyGroups(estate.id);
  const allInterests = useMemo(() => interests ?? [], [interests]);
  const interestsByItem = useMemo(() => groupInterestsByItem(allInterests), [allInterests]);
  const { members, invites, loading: peopleLoading, error: peopleError } = useMembersAndInvites(estate.id);
  const interestCounts = useMemo(() => interestCountsByUid(allInterests), [allInterests]);
  const people: AdminPeople = {
    members,
    invites,
    interestCounts,
    loading: peopleLoading || interests === null,
    error: peopleError,
  };
  const membersKnown = !peopleLoading && !peopleError;
  const summaries = adminAreaSummaries({
    items: itemsLoading ? null : items.length,
    members: membersKnown ? members.length : null,
    pendingInvites: invites.length,
    interests: interests === null ? null : interests.length,
    interestsOpen: estate.interestsOpen,
  });

  const data: AdminData = {
    estate,
    items,
    lists,
    interests: allInterests,
    interestsByItem,
    groups,
    people,
    loading: itemsLoading || interests === null,
  };

  return (
    // pb: room for the phone tab bar, and the floating "+" above it when it shows.
    <div className={`min-h-screen bg-gray-50 md:pb-0 ${showsAddItemButton(estate.slug, pathname) ? "pb-36" : "pb-20"}`}>
      <Header estate={estate} />
      <div className="max-w-7xl mx-auto px-4 py-6 md:flex md:gap-6">
        <AdminSidebar slug={estate.slug} summaries={summaries} />
        <main className="flex-1 min-w-0">
          <Outlet context={data} />
        </main>
      </div>
      <AddItemFab slug={estate.slug} />
      <AdminTabBar slug={estate.slug} />
    </div>
  );
}

/**
 * The bare /e/:slug/admin and unknown segments: replace-redirect to the
 * landing area, so Back doesn't return here and loop.
 */
export function AdminLanding() {
  const estate = useCurrentEstate();
  return <Navigate to={adminAreaPath(estate.slug, landingArea(estate.interestsOpen))} replace />;
}
