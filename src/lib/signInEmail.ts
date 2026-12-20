// The address an emailed sign-in link was sent to, so opening the link in the
// same browser needn't ask for it again. Best-effort: when storage is blocked
// or full, nothing is remembered and the sign-in page asks for the address.
const KEY = "emailForSignIn";

type GetStorage = () => Storage;
const browserStorage: GetStorage = () => window.localStorage;

function attempt<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

/** Remembers the address; if that fails, forgets any older one so it isn't used instead. */
export function rememberSignInEmail(email: string, storage: GetStorage = browserStorage): void {
  try {
    storage().setItem(KEY, email);
  } catch {
    forgetSignInEmail(storage);
  }
}

export function rememberedSignInEmail(storage: GetStorage = browserStorage): string | null {
  return attempt(() => storage().getItem(KEY), null);
}

export function forgetSignInEmail(storage: GetStorage = browserStorage): void {
  attempt(() => storage().removeItem(KEY), undefined);
}
