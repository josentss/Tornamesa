"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { ErrorMessage } from "@/components/shared";
import TurnstileWidget from "@/components/TurnstileWidget";
import { verifyTurnstileToken } from "@/lib/turnstile";
import { isEmail } from "@/lib/authErrors";
import FieldError from "@/components/auth/FieldError";
import { useCaptcha } from "@/components/auth/useCaptcha";

export default function ForgotPasswordPage() {
  const { resetPassword } = useAuth();
  const [email, setEmail] = useState("");
  const captcha = useCaptcha();
  const [fields, setFields] = useState({});
  const busy = useRef(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (busy.current) return;
    setError("");

    const problems = {};
    if (!isEmail(email)) problems.email = "Enter a valid email address.";
    if (!captcha.token) problems.captcha = "Complete the security check.";
    setFields(problems);
    if (Object.keys(problems).length) return;

    busy.current = true;
    setSubmitting(true);
    try {
      await verifyTurnstileToken(captcha.token);
      await resetPassword(email);
      setSent(true);
    } catch (err) {
      setError(err.message || "Could not send the email.");
      captcha.reset();
    } finally {
      busy.current = false;
      setSubmitting(false);
    }
  };

  return (
    <main className="flex-1 flex items-center justify-center px-4 py-12 sm:py-16">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Reset password
          </h1>
          <p className="text-stone-400 text-sm mt-2">
            We will email you a link to choose a new one
          </p>
        </div>

        <div className="bg-[#131e2c]/90 border border-[#2a3645] rounded-2xl p-5 sm:p-7 shadow-xl">
          {error && (
            <ErrorMessage message={error} onDismiss={() => setError("")} />
          )}

          {sent ? (
            <p role="status" className="text-sm text-stone-300 text-center">
              If the email is registered, you will receive a reset link. Open it
              in this same browser.
            </p>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div>
                <label
                  htmlFor="email"
                  className="block text-[11px] text-stone-500 uppercase tracking-wider font-semibold mb-1.5"
                >
                  Email
                </label>
                <input
                  id="email"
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
                {submitting ? "Sending..." : "Send reset link"}
              </button>
            </form>
          )}

          <p className="text-center text-sm text-stone-400 mt-6">
            <Link href="/auth/login" className="text-[#7cc7e8] hover:underline font-medium">
              Back to log in
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
