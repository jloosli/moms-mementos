// No Firebase imports here: scripts/migrate-to-estates/plan.ts uses interestId too.
import type { InterestRecord } from "./adminInterests";

/** The ID of a Member's Interest in an Item: estates/{id}/interests/{uid}_{itemId}. */
export function interestId(uid: string, itemId: string): string {
  return `${uid}_${itemId}`;
}

/** A stored Interest doc's fields as an InterestRecord (missing fields read as ""). */
export function toInterestRecord(data: Record<string, unknown>): InterestRecord {
  return {
    itemId: String(data.itemId ?? ""),
    uid: String(data.uid ?? ""),
    email: String(data.email ?? ""),
    displayName: String(data.displayName ?? ""),
  };
}
