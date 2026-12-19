"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { createPasswordRecoveryClient, isSupabaseConfigured } from "@/lib/supabase/client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const submitLock = useRef(false);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    if (!isSupabaseConfigured()) {
      setError("Password recovery is unavailable until Supabase is configured.");
      return;
    }
    if (submitLock.current) return;
    submitLock.current = true;
    setBusy(true);
    try {
      const redirectOrigin = process.env.NEXT_PUBLIC_SITE_URL?.trim() || window.location.origin;
      const redirectUrl = new URL("/reset-password", redirectOrigin);
      const { error: resetError } = await createPasswordRecoveryClient().auth.resetPasswordForEmail(email.trim(), {
        redirectTo: redirectUrl.toString(),
      });
      if (resetError) throw resetError;
      setSent(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not request a password reset. Please try again.");
    } finally {
      submitLock.current = false;
      setBusy(false);
    }
  };

  return <section className="form-shell auth-shell" aria-labelledby="forgot-heading">
    <Link href="/" className="auth-brand" aria-label="SHOPSEE home"><span className="brand-mark">s</span><span>shopsee</span><span className="brand-dot">.</span></Link>
    <p className="eyebrow">Account recovery</p>
    <h1 id="forgot-heading">Reset your password.</h1>
    <p>Enter the email address linked to your SHOPSEE account and we&apos;ll send a reset link if an account exists.</p>
    {sent ? <div className="form-success" role="status">If an account exists for that email, a password reset link is on its way.</div> : <form onSubmit={submit}>
      <div className="form-field">
        <label htmlFor="email">Email address</label>
        <input id="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button-primary button-full" disabled={busy} aria-busy={busy}>{busy ? "Sending reset link…" : "Send reset link"}</button>
    </form>}
    <p className="auth-switch"><Link href="/login">Back to log in</Link></p>
  </section>;
}
