// The address an emailed sign-in link was sent to, so opening the link in the
// same browser needn't ask for it again. Best-effort: when storage is blocked
// or full, nothing is remembered and the sign-in page asks for the address.
const KEY = "emailForSignIn";

type GetStorage = () => Storage;
const local: GetStorage = () => window.localStorage;

function attempt<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

export function rememberSignInEmail(email: string, storage: GetStorage = local): void {
  attempt(() => storage().setItem(KEY, email), undefined);
}

export function rememberedSignInEmail(storage: GetStorage = local): string | null {
  return attempt(() => storage().getItem(KEY), null);
}

export function forgetSignInEmail(storage: GetStorage = local): void {
  attempt(() => storage().removeItem(KEY), undefined);
}
