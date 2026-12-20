import { httpsCallable } from "firebase/functions";
import type { Role } from "./estates";
import { functions } from "./firebase";

// Member management goes through Cloud Functions (functions/src/memberManagement.ts),
// which enforce the at-least-one-Estate-Admin rule in a transaction. Their
// refusals arrive as errors whose message can be shown as is.

export async function changeMemberRole(estateId: string, uid: string, role: Role): Promise<void> {
  await httpsCallable(functions, "changeMemberRole")({ estateId, uid, role });
}

export async function removeMember(estateId: string, uid: string): Promise<void> {
  await httpsCallable(functions, "removeMember")({ estateId, uid });
}

export async function leaveEstate(estateId: string): Promise<void> {
  await httpsCallable(functions, "leaveEstate")({ estateId });
}
