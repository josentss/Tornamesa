"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { ErrorMessage } from "@/components/shared";
import TurnstileWidget from "@/components/TurnstileWidget";
import { verifyTurnstileToken } from "@/lib/turnstile";
import { isEmail } from "@/lib/authErrors";
import FieldError from "@/components/auth/FieldError";
import { useCaptcha } from "@/components/auth/useCaptcha";

export default function LoginPage() {
  const { signIn, user } = useAuth();
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const captcha = useCaptcha();
  const [fields, setFields] = useState({});
  const busy = useRef(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!user) return;
    if (user.onboarding_completed === false) {
      router.replace("/onboarding");
    } else {
      router.replace("/");
    }
  }, [user, router]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (busy.current) return;
    setError("");

    const problems = {};
    if (!isEmail(email)) problems.email = "Enter a valid email address.";
    if (!password) problems.password = "Enter your password.";
    if (!captcha.token) problems.captcha = "Complete the security check.";
    setFields(problems);
    if (Object.keys(problems).length) return;

    busy.current = true;
    setSubmitting(true);
    try {
      await verifyTurnstileToken(captcha.token);
      const result = await signIn(email.trim(), password);
      // Stay locked while the app navigates: a second tap would reuse the token.
      if (result?.user?.onboarding_completed === false) {
        router.replace("/onboarding");
      } else {
        router.replace("/");
      }
      router.refresh();
    } catch (err) {
      setError(err.message || "Could not log in. Try again.");
      captcha.reset();
      busy.current = false;
      setSubmitting(false);
    }
  };

  return (
    <main className="flex-1 flex items-center justify-center px-4 py-12 sm:py-16">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Log in
          </h1>
          <p className="text-stone-400 text-sm mt-2">
            Welcome back to Tornamesa
          </p>
        </div>

        <div className="bg-[#131e2c]/90 border border-[#2a3645] rounded-2xl p-5 sm:p-7 shadow-xl">
          {error && (
            <ErrorMessage message={error} onDismiss={() => setError("")} />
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
                Password
              </label>
              <input
                type="password"
                autoComplete="current-password"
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

            <div className="flex justify-end -mt-2">
              <Link
                href="/auth/forgot-password"
                className="text-xs text-[#7cc7e8] hover:underline"
              >
                Forgot your password?
              </Link>
            </div>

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
              {submitting ? "Signing in..." : "Log in"}
            </button>
          </form>

          <p className="text-center text-sm text-stone-400 mt-6">
            Don&apos;t have an account?{" "}
            <Link
              href="/auth/register"
              className="text-[#7cc7e8] hover:underline font-medium"
            >
              Sign up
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
