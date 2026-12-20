import { useOutletContext } from "react-router-dom";
import type { MyEstate } from "../../lib/estates";
import type { EstateLists, GalleryItem } from "../../lib/gallery";
import type { InterestRecord } from "../../lib/adminInterests";
import type { NamesById } from "../../lib/names";
import type { PendingInvite } from "../../lib/inviteData";
import type { MemberRecord } from "../../lib/members";

/** The Estate's Members and pending Invites, with each Member's Interest count. */
export interface AdminPeople {
  members: MemberRecord[];
  invites: PendingInvite[];
  interestCounts: Map<string, number>;
  /** Members, Invites or Interests are still loading. */
  loading: boolean;
  error: string | null;
}

/**
 * The Estate data every admin area (and the navigation's summaries) reads,
 * subscribed once in AdminLayout so switching areas doesn't refetch.
 */
export interface AdminData {
  estate: MyEstate;
  items: GalleryItem[];
  lists: EstateLists;
  /** Empty until loaded: check `loading`. */
  interests: InterestRecord[];
  interestsByItem: Map<string, InterestRecord[]>;
  groups: NamesById;
  people: AdminPeople;
  /** Items or Interests are still loading. */
  loading: boolean;
}

export function useAdminData(): AdminData {
  return useOutletContext<AdminData>();
}
