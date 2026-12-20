import type { DocumentReference, Firestore, Transaction } from "firebase-admin/firestore";

export type Role = "member" | "estateAdmin";

/** A refusal the callable wrappers turn into an HttpsError with the same code. */
export class MemberManagementError extends Error {
  constructor(
    readonly code: "invalid-argument" | "permission-denied" | "not-found" | "failed-precondition",
    message: string,
  ) {
    super(message);
    this.name = "MemberManagementError";
  }
}

export const LAST_ADMIN_MESSAGE = {
  demote: "You're the only Estate Admin. Make someone else an Estate Admin before you change your own role.",
  remove: "This is the only Estate Admin. Make someone else an Estate Admin first.",
  leave: "You're the only Estate Admin. Make someone else an Estate Admin before you leave.",
};

function requireString(value: unknown, name: string): string {
  if (typeof value !== "string" || value.length === 0 || value.includes("/")) {
    throw new MemberManagementError("invalid-argument", `Missing or invalid ${name}.`);
  }
  return value;
}

function memberRef(db: Firestore, estateId: string, uid: string): DocumentReference {
  return db.collection("estates").doc(estateId).collection("members").doc(uid);
}

/** The caller's role in the Estate, or null when they aren't a Member. */
async function roleIn(tx: Transaction, db: Firestore, estateId: string, uid: string): Promise<Role | null> {
  const snap = await tx.get(memberRef(db, estateId, uid));
  if (!snap.exists) return null;
  return snap.get("role") === "estateAdmin" ? "estateAdmin" : "member";
}

async function requireEstateAdmin(tx: Transaction, db: Firestore, estateId: string, callerUid: string) {
  if ((await roleIn(tx, db, estateId, callerUid)) !== "estateAdmin") {
    throw new MemberManagementError("permission-denied", "Only Estate Admins can manage Members.");
  }
}

async function estateAdminCount(tx: Transaction, db: Firestore, estateId: string): Promise<number> {
  const admins = await tx.get(
    db.collection("estates").doc(estateId).collection("members").where("role", "==", "estateAdmin"),
  );
  return admins.size;
}

/**
 * Deletes the member record and every Interest of that Member, inside the
 * transaction. Family Group membership lives on the member record, so it goes
 * with it; Recipients (on Items) are untouched. All reads happen before writes.
 */
async function deleteMembership(tx: Transaction, db: Firestore, estateId: string, uid: string) {
  const interests = await tx.get(
    db.collection("estates").doc(estateId).collection("interests").where("uid", "==", uid),
  );
  for (const interest of interests.docs) tx.delete(interest.ref);
  tx.delete(memberRef(db, estateId, uid));
  return interests.size;
}

export interface ChangeRoleInput {
  estateId: unknown;
  uid: unknown;
  role: unknown;
}

/** An Estate Admin sets anyone's role, their own included; the last Estate Admin can't be demoted. */
export async function changeMemberRole(db: Firestore, callerUid: string, input: ChangeRoleInput): Promise<void> {
  const estateId = requireString(input.estateId, "Estate");
  const uid = requireString(input.uid, "Member");
  if (input.role !== "member" && input.role !== "estateAdmin") {
    throw new MemberManagementError("invalid-argument", "The role must be Member or Estate Admin.");
  }
  const role: Role = input.role;
  await db.runTransaction(async (tx) => {
    await requireEstateAdmin(tx, db, estateId, callerUid);
    const current = await roleIn(tx, db, estateId, uid);
    if (!current) throw new MemberManagementError("not-found", "That person isn't a Member of this Estate.");
    if (current === role) return;
    if (current === "estateAdmin" && (await estateAdminCount(tx, db, estateId)) <= 1) {
      throw new MemberManagementError("failed-precondition", LAST_ADMIN_MESSAGE.demote);
    }
    tx.update(memberRef(db, estateId, uid), { role });
  });
}

export interface RemoveMemberInput {
  estateId: unknown;
  uid: unknown;
}

/** An Estate Admin removes a Member (their member record and Interests). Resolves the number of Interests deleted. */
export async function removeMember(
  db: Firestore,
  callerUid: string,
  input: RemoveMemberInput,
): Promise<{ interestsDeleted: number }> {
  const estateId = requireString(input.estateId, "Estate");
  const uid = requireString(input.uid, "Member");
  return db.runTransaction(async (tx) => {
    await requireEstateAdmin(tx, db, estateId, callerUid);
    const current = await roleIn(tx, db, estateId, uid);
    if (!current) throw new MemberManagementError("not-found", "That person isn't a Member of this Estate.");
    if (current === "estateAdmin" && (await estateAdminCount(tx, db, estateId)) <= 1) {
      throw new MemberManagementError("failed-precondition", LAST_ADMIN_MESSAGE.remove);
    }
    return { interestsDeleted: await deleteMembership(tx, db, estateId, uid) };
  });
}

/** The caller leaves the Estate (member record and Interests). The last Estate Admin can't. */
export async function leaveEstate(
  db: Firestore,
  callerUid: string,
  input: { estateId: unknown },
): Promise<{ interestsDeleted: number }> {
  const estateId = requireString(input.estateId, "Estate");
  return db.runTransaction(async (tx) => {
    const current = await roleIn(tx, db, estateId, callerUid);
    if (!current) throw new MemberManagementError("not-found", "You aren't a Member of this Estate.");
    if (current === "estateAdmin" && (await estateAdminCount(tx, db, estateId)) <= 1) {
      throw new MemberManagementError("failed-precondition", LAST_ADMIN_MESSAGE.leave);
    }
    return { interestsDeleted: await deleteMembership(tx, db, estateId, callerUid) };
  });
}
