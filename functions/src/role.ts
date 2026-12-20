export type Role = "member" | "estateAdmin";

/** A stored role value as a Role: anything but "estateAdmin" counts as a Member. */
export function toRole(value: unknown): Role {
  return value === "estateAdmin" ? "estateAdmin" : "member";
}
