import { describe, expect, it } from "vitest";
import { forgetSignInEmail, rememberSignInEmail, rememberedSignInEmail } from "./signInEmail";

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k) => map.get(k) ?? null,
    key: (i) => [...map.keys()][i] ?? null,
    removeItem: (k) => void map.delete(k),
    setItem: (k, v) => void map.set(k, v),
  };
}

const blocked = (): Storage => {
  throw new DOMException("The operation is insecure.", "SecurityError");
};
const full: Storage = {
  ...memoryStorage(),
  getItem: () => {
    throw new Error("denied");
  },
  setItem: () => {
    throw new DOMException("quota", "QuotaExceededError");
  },
  removeItem: () => {
    throw new Error("denied");
  },
};

describe("sign-in email memory", () => {
  it("remembers the address until it is forgotten", () => {
    const storage = memoryStorage();
    rememberSignInEmail("ann@example.com", () => storage);
    expect(rememberedSignInEmail(() => storage)).toBe("ann@example.com");
    forgetSignInEmail(() => storage);
    expect(rememberedSignInEmail(() => storage)).toBeNull();
  });

  it("forgets the previous address when storing a new one fails", () => {
    const storage = memoryStorage();
    rememberSignInEmail("old@example.com", () => storage);
    const failingWrites: Storage = Object.assign(storage, {
      setItem: () => {
        throw new DOMException("quota", "QuotaExceededError");
      },
    });
    rememberSignInEmail("new@example.com", () => failingWrites);
    expect(rememberedSignInEmail(() => failingWrites)).toBeNull();
  });

  it("is best-effort: blocked or failing storage remembers nothing and never throws", () => {
    for (const storage of [blocked, () => full]) {
      expect(() => rememberSignInEmail("ann@example.com", storage)).not.toThrow();
      expect(rememberedSignInEmail(storage)).toBeNull();
      expect(() => forgetSignInEmail(storage)).not.toThrow();
    }
  });
});
