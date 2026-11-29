"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { ErrorMessage, LoadingSpinner } from "@/components/shared";
import { createClient } from "@/lib/supabase/client";
import { clearRecovery, hasRecovery } from "@/lib/passwordRecovery";
import FieldError from "@/components/auth/FieldError";

const input =
  "w-full bg-[#0a121c] border border-[#2a3645] rounded-lg p-3 text-sm text-white focus:outline-none focus:border-[#7cc7e8] transition-colors";
const label =
  "block text-[11px] text-stone-500 uppercase tracking-wider font-semibold mb-1.5";
const primary =
  "block w-full text-center bg-[#7cc7e8] text-[#0a121c] py-2.5 rounded-lg text-sm font-semibold hover:bg-[#a5d8f0] transition-all disabled:opacity-50";

export default function ResetPasswordPage() {
  const { updatePassword, signOut } = useAuth();
  const [status, setStatus] = useState("checking"); // checking | ready | invalid | done
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [fields, setFields] = useState({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      // getSession waits for the client to process the link in the URL; the
      // recovery event is delivered on the following tick.
      const { data } = await createClient().auth.getSession();
      await new Promise((resolve) => setTimeout(resolve, 50));
      if (!cancelled) {
        setStatus(hasRecovery(data?.session?.user?.id) ? "ready" : "invalid");
      }
    };
    check().catch(() => !cancelled && setStatus("invalid"));
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    // Same minimum as sign up and account settings.
    const problems = {};
    if (password.length < 6) problems.password = "Use at least 6 characters.";
    if (confirm !== password) problems.confirm = "Passwords do not match.";
    setFields(problems);
    if (Object.keys(problems).length) return;

    setSubmitting(true);
    try {
      await updatePassword(password);
      clearRecovery();
    } catch (err) {
      setError(err.message || "Could not update your password.");
      setSubmitting(false);
      return;
    }

    // Wait for the sign out before offering "Log in". The client drops the local
    // session even if the server call fails.
    await signOut().catch(() => {});
    setStatus("done");
  };

  return (
    <main className="flex-1 flex items-center justify-center px-4 py-12 sm:py-16">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            New password
          </h1>
        </div>

        <div className="bg-[#131e2c]/90 border border-[#2a3645] rounded-2xl p-5 sm:p-7 shadow-xl">
          {error && (
            <ErrorMessage message={error} onDismiss={() => setError("")} />
          )}

          {status === "checking" && <LoadingSpinner message="Checking your link..." />}

          {status === "invalid" && (
            <div className="space-y-4 text-center">
              <p className="text-sm text-stone-300">
                This link has expired, was already used, or was opened in a
                different browser from the one that requested it.
              </p>
              <Link href="/auth/forgot-password" className={primary}>
                Request a new link
              </Link>
            </div>
          )}

          {status === "ready" && (
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div>
                <label htmlFor="password" className={label}>New password</label>
                <input id="password" type="password" autoComplete="new-password" value={password}
                  onChange={(e) => setPassword(e.target.value)} disabled={submitting} className={input}
                  aria-invalid={!!fields.password} />
                <FieldError id="password-error" message={fields.password} />
              </div>
              <div>
                <label htmlFor="confirm" className={label}>Confirm password</label>
                <input id="confirm" type="password" autoComplete="new-password" value={confirm}
                  onChange={(e) => setConfirm(e.target.value)} disabled={submitting} className={input}
                  aria-invalid={!!fields.confirm} />
                <FieldError id="confirm-error" message={fields.confirm} />
              </div>
              <button type="submit" disabled={submitting} className={primary}>
                {submitting ? "Saving..." : "Save password"}
              </button>
            </form>
          )}

          {status === "done" && (
            <div className="space-y-4 text-center">
              <p role="status" className="text-sm text-stone-300">Password updated.</p>
              <Link href="/auth/login" className={primary}>Log in</Link>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
