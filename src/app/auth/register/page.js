"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { ErrorMessage } from "@/components/shared";
import TurnstileWidget from "@/components/TurnstileWidget";
import { verifyTurnstileToken } from "@/lib/turnstile";
import { isEmail } from "@/lib/authErrors";
import { RESERVED_USERNAMES } from "@/lib/validators";
import FieldError from "@/components/auth/FieldError";
import { useCaptcha } from "@/components/auth/useCaptcha";

export default function RegisterPage() {
  const { signUp, user } = useAuth();
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [acceptTerms, setAcceptTerms] = useState(false);
  const captcha = useCaptcha();
  const [fields, setFields] = useState({});
  const busy = useRef(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) router.replace("/");
  }, [user, router]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (busy.current) return;
    setError("");
    setSuccess("");

    const cleanUser = username.trim().toLowerCase();
    const problems = {};
    if (!isEmail(email)) problems.email = "Enter a valid email address.";
    if (!/^[a-z0-9_]{3,20}$/.test(cleanUser)) {
      problems.username = "Use 3–20 letters, numbers or underscores.";
    } else if (RESERVED_USERNAMES.includes(cleanUser)) {
      problems.username = "This username is reserved.";
    }
    if (password.length < 6) problems.password = "Use at least 6 characters.";
    if (confirmPassword !== password) problems.confirm = "Passwords do not match.";
    if (!acceptTerms) problems.terms = "Accept the terms to continue.";
    if (!captcha.token) problems.captcha = "Complete the security check.";
    setFields(problems);
    if (Object.keys(problems).length) return;

    busy.current = true;
    setSubmitting(true);
    let tokenUsed = false;
    try {
      // Username taken?
      try {
        const res = await fetch(
          `/api/profiles/username/${encodeURIComponent(cleanUser)}`
        );
        if (res.ok) {
          setFields({ username: "This username is already taken." });
          busy.current = false;
          setSubmitting(false);
          return;
        }
      } catch {
        /* network — continue */
      }

      tokenUsed = true;
      await verifyTurnstileToken(captcha.token);
      await signUp(email.trim(), password, cleanUser);
      setSuccess("Account created. You can log in now.");
      // Stays locked until the redirect.
      setTimeout(() => router.push("/auth/login"), 1200);
    } catch (err) {
      setError(err.message || "Could not create your account.");
      if (tokenUsed) captcha.reset();
      busy.current = false;
      setSubmitting(false);
    }
  };

  return (
    <main className="flex-1 flex items-center justify-center px-4 py-12 sm:py-16">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Create account
          </h1>
          <p className="text-stone-400 text-sm mt-2">Join Tornamesa</p>
        </div>

        <div className="bg-[#131e2c]/90 border border-[#2a3645] rounded-2xl p-5 sm:p-7 shadow-xl">
          {error && (
            <ErrorMessage message={error} onDismiss={() => setError("")} />
          )}
          {success && (
            <div className="mb-4 p-3 bg-green-900/20 border border-green-800 text-green-300 text-sm rounded-xl">
              ✓ {success}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label className="block text-[11px] text-stone-500 uppercase tracking-wider font-semibold mb-1.5">
                Email
              </label>
              <input
                type="email"
                autoComplete="email"
                value={email}
                aria-invalid={!!fields.email}
                aria-describedby={fields.email ? "email-error" : undefined}
                onChange={(e) => setEmail(e.target.value)}
                disabled={submitting}
                placeholder="you@example.com"
                className="w-full bg-[#0a121c] border border-[#2a3645] rounded-lg p-3 text-sm text-white placeholder:text-stone-600 focus:outline-none focus:border-[#7cc7e8] transition-colors"
              />
              <FieldError id="email-error" message={fields.email} />
            </div>

            <div>
              <label className="block text-[11px] text-stone-500 uppercase tracking-wider font-semibold mb-1.5">
                Username
              </label>
              <input
                type="text"
                autoComplete="username"
                value={username}
                aria-invalid={!!fields.username}
                aria-describedby={fields.username ? "username-error" : undefined}
                onChange={(e) => setUsername(e.target.value)}
                disabled={submitting}
                placeholder="yourname"
                className="w-full bg-[#0a121c] border border-[#2a3645] rounded-lg p-3 text-sm text-white placeholder:text-stone-600 focus:outline-none focus:border-[#7cc7e8] transition-colors"
              />
              <FieldError id="username-error" message={fields.username} />
              <p className="text-[10px] text-stone-600 mt-1">
                3–20 characters: a–z, 0–9, underscore
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-stone-500 uppercase tracking-wider font-semibold mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  aria-invalid={!!fields.password}
                  aria-describedby={fields.password ? "password-error" : undefined}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={submitting}
                  placeholder="••••••••"
                  className="w-full bg-[#0a121c] border border-[#2a3645] rounded-lg p-3 text-sm text-white placeholder:text-stone-600 focus:outline-none focus:border-[#7cc7e8] transition-colors"
                />
                <FieldError id="password-error" message={fields.password} />
              </div>
              <div>
                <label className="block text-[11px] text-stone-500 uppercase tracking-wider font-semibold mb-1.5">
                  Confirm
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  aria-invalid={!!fields.confirm}
                  aria-describedby={fields.confirm ? "confirm-error" : undefined}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={submitting}
                  placeholder="••••••••"
                  className="w-full bg-[#0a121c] border border-[#2a3645] rounded-lg p-3 text-sm text-white placeholder:text-stone-600 focus:outline-none focus:border-[#7cc7e8] transition-colors"
                />
                <FieldError id="confirm-error" message={fields.confirm} />
              </div>
            </div>

            <label className="flex items-start gap-2 cursor-pointer text-xs text-stone-400">
              <input
                type="checkbox"
                checked={acceptTerms}
                onChange={(e) => setAcceptTerms(e.target.checked)}
                disabled={submitting}
                className="mt-0.5 w-3.5 h-3.5 rounded border-[#2a3645] bg-[#0a121c]"
              />
              <span>I accept the terms of service and privacy policy.</span>
            </label>
            <FieldError id="terms-error" message={fields.terms} />

            <div className="pt-1 flex justify-center min-h-[65px]">
              <TurnstileWidget
                key={captcha.widgetKey}
                onToken={captcha.setToken}
                onExpire={() => captcha.setToken(null)}
              />
            </div>
            <div className="flex justify-center">
              <FieldError id="captcha-error" message={fields.captcha} />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-[#7cc7e8] text-[#0a121c] py-2.5 rounded-lg text-sm font-semibold hover:bg-[#a5d8f0] transition-all disabled:opacity-50 shadow-lg shadow-[#7cc7e8]/10"
            >
              {submitting ? "Creating account..." : "Sign up"}
            </button>
          </form>

          <p className="text-center text-sm text-stone-400 mt-6">
            Already have an account?{" "}
            <Link
              href="/auth/login"
              className="text-[#7cc7e8] hover:underline font-medium"
            >
              Log in
            </Link>
          </p>
        </div>

        <p className="text-center mt-6">
          <Link
            href="/"
            className="text-xs text-stone-500 hover:text-stone-300 transition-colors"
          >
            ← Back to home
          </Link>
        </p>
      </div>
    </main>
  );
}
