import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { inviteEmailError, normalizeEmail } from "../lib/invites";

function errorText(err: unknown): string {
  const code = (err as { code?: string } | null)?.code ?? "";
  if (code === "auth/invalid-action-code" || code === "auth/expired-action-code") {
    return "This sign-in link has expired or was already used. Request a new one below.";
  }
  if (code === "auth/invalid-email") return "That email address doesn't match the one the link was sent to.";
  return err instanceof Error ? err.message : "Something went wrong. Please try again.";
}

export default function LoginPage() {
  const { signInWithGoogle, sendSignInLink, isSignInLink, emailForSignInLink, completeSignInLink } = useAuth();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const from = (location.state as { from?: string } | null)?.from ?? searchParams.get("from");

  const [openedFromLink] = useState(() => isSignInLink());
  const [email, setEmail] = useState(() => (openedFromLink ? emailForSignInLink() ?? "" : ""));
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [linkFailed, setLinkFailed] = useState(false);
  const autoCompleted = useRef(false);

  const finishLink = async (address: string) => {
    setBusy(true);
    setError(null);
    try {
      await completeSignInLink(address);
      // PublicRoute takes over once the user is signed in.
    } catch (err) {
      setError(errorText(err));
      setLinkFailed(true);
      setBusy(false);
    }
  };

  // Opened in the browser that asked for the link: finish without asking again.
  useEffect(() => {
    const stored = emailForSignInLink();
    if (openedFromLink && stored && !autoCompleted.current) {
      autoCompleted.current = true;
      void finishLink(stored);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openedFromLink]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const address = normalizeEmail(email);
    const problem = inviteEmailError(address);
    if (problem) {
      setError(problem);
      return;
    }
    if (openedFromLink && !linkFailed) {
      await finishLink(address);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await sendSignInLink(address, from);
      setSentTo(address);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function onGoogle() {
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const code = (err as { code?: string } | null)?.code;
      if (code !== "auth/popup-closed-by-user" && code !== "auth/cancelled-popup-request") {
        setError(errorText(err));
      }
    }
  }

  const confirming = openedFromLink && !linkFailed;

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="max-w-md w-full mx-4 text-center">
        <h1 className="text-4xl font-bold text-purple-700 mb-2">
          Mom's Mementos
        </h1>
        <p className="text-gray-600 mb-8">
          Browse family items and indicate your interest
        </p>

        {confirming ? (
          busy ? (
            <p className="text-gray-600">Signing you in...</p>
          ) : (
            <p className="text-gray-600 mb-4">Confirm the email address you asked for the sign-in link with.</p>
          )
        ) : (
          <>
            <button
              onClick={onGoogle}
              className="inline-flex items-center gap-3 px-6 py-3 bg-white border border-gray-300 rounded-lg shadow-sm hover:shadow-md transition-shadow text-gray-700 font-medium cursor-pointer"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
              Sign in with Google
            </button>
            <div className="flex items-center gap-3 my-6 text-sm text-gray-400">
              <span className="flex-1 border-t" />
              or
              <span className="flex-1 border-t" />
            </div>
          </>
        )}

        {sentTo ? (
          <div className="bg-white border rounded-lg p-4 text-sm text-gray-700">
            We sent a sign-in link to <span className="font-medium">{sentTo}</span>. Open it on this device to sign in.
            <button
              onClick={() => setSentTo(null)}
              className="block mx-auto mt-3 text-purple-700 hover:text-purple-900 underline cursor-pointer"
            >
              Use a different address
            </button>
          </div>
        ) : (
          !(confirming && busy) && (
            <form onSubmit={onSubmit} className="flex flex-col gap-3">
              <label htmlFor="login-email" className="sr-only">
                Email address
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
              <button
                type="submit"
                disabled={busy}
                className="px-6 py-3 bg-purple-700 text-white rounded-lg font-medium hover:bg-purple-800 disabled:opacity-50 cursor-pointer"
              >
                {confirming ? "Sign in" : busy ? "Sending..." : "Email me a sign-in link"}
              </button>
              <p className="text-xs text-gray-500">Use the address your Invite was sent to.</p>
            </form>
          )
        )}

        {error && <p className="mt-4 text-sm text-red-600">{error}</p>}
      </div>
    </div>
  );
}
