import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";

export function LoadingScreen({ label = "Loading..." }: { label?: string }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="text-gray-500">{label}</div>
    </div>
  );
}

function MessageScreen({ title, children }: { title: string; children?: ReactNode }) {
  const { user, logout } = useAuth();
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="max-w-md w-full mx-4 text-center bg-white border rounded-lg p-8 shadow-sm">
        <h1 className="text-xl font-bold text-gray-900 mb-3">{title}</h1>
        {children}
        <p className="text-sm text-gray-500 mt-4">
          Signed in as <span className="font-medium text-gray-700">{user?.email}</span>
        </p>
        <button
          onClick={logout}
          className="mt-4 text-sm text-purple-700 hover:text-purple-900 underline cursor-pointer"
        >
          Sign out
        </button>
      </div>
    </div>
  );
}

/** Shown when a slug doesn't exist or the person isn't a Member: one screen for both. */
export function NoAccessScreen() {
  return (
    <MessageScreen title="This Estate doesn't exist or you don't have access">
      <Link to="/estates" className="text-purple-700 hover:text-purple-900 underline">
        Go to your Estates
      </Link>
    </MessageScreen>
  );
}

export function NoEstatesScreen() {
  return (
    <MessageScreen title="You haven't been invited to an Estate yet">
      <p className="text-gray-600 text-sm">
        If someone invited you, sign in with the email address they sent the Invite to.
      </p>
    </MessageScreen>
  );
}

export function ErrorScreen({ message, onRetry }: { message: string; onRetry?: () => Promise<void> }) {
  const [retrying, setRetrying] = useState(false);
  async function retry() {
    setRetrying(true);
    try {
      await onRetry?.();
    } finally {
      setRetrying(false);
    }
  }
  return (
    <MessageScreen title="Something went wrong">
      <p className="text-gray-600 text-sm">{message}</p>
      {onRetry && (
        <button
          onClick={retry}
          disabled={retrying}
          className="mt-4 px-4 py-2 bg-purple-700 text-white rounded-lg text-sm hover:bg-purple-800 transition-colors cursor-pointer disabled:opacity-50"
        >
          {retrying ? "Retrying..." : "Retry"}
        </button>
      )}
    </MessageScreen>
  );
}
