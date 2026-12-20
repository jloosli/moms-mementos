import type { DocumentData } from "firebase/firestore";
import type { NamesById } from "./names";

/** An Item's Distribution status. Only Estate Admins write it. */
export type DistributionStatus = "undecided" | "given" | "notGiven";

/** An Item's Distribution: its status and Recipient Family Groups (several means shared). */
export interface Distribution {
  status: DistributionStatus;
  recipientFamilyGroupIds: string[];
}

export const UNDECIDED: Distribution = { status: "undecided", recipientFamilyGroupIds: [] };
export const NOT_GIVEN: Distribution = { status: "notGiven", recipientFamilyGroupIds: [] };

/** The Distribution stored on an Item doc; anything missing or unknown reads as Undecided. */
export function readDistribution(data: DocumentData): Distribution {
  const ids = Array.isArray(data.recipientFamilyGroupIds)
    ? (data.recipientFamilyGroupIds as unknown[]).filter((id): id is string => typeof id === "string")
    : [];
  if (data.distributionStatus === "given" && ids.length > 0) return { status: "given", recipientFamilyGroupIds: ids };
  if (data.distributionStatus === "notGiven") return { ...NOT_GIVEN };
  return { ...UNDECIDED };
}

/** What a gallery card shows: "Given to the ___ Family Group", "Shared", "Not given", or nothing. */
export function distributionLabel(d: Distribution, groups: NamesById): string | null {
  if (d.status === "notGiven") return "Not given";
  if (d.status !== "given" || d.recipientFamilyGroupIds.length === 0) return null;
  if (d.recipientFamilyGroupIds.length > 1) return "Shared";
  const name = groups[d.recipientFamilyGroupIds[0]];
  return name ? `Given to the ${name} Family Group` : "Given";
}

/** True when the Family Group is a Recipient of the Item (which is then Given). */
export function isRecipient(d: Distribution, groupId: string): boolean {
  return d.status === "given" && d.recipientFamilyGroupIds.includes(groupId);
}

/** Ticks or unticks one Recipient. No Recipients left means Undecided. */
export function toggleRecipient(d: Distribution, groupId: string, ticked: boolean): Distribution {
  const current = d.status === "given" ? d.recipientFamilyGroupIds : [];
  const ids = ticked
    ? current.includes(groupId) ? current : [...current, groupId]
    : current.filter((id) => id !== groupId);
  return ids.length > 0 ? { status: "given", recipientFamilyGroupIds: ids } : { ...UNDECIDED };
}
