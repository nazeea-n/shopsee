"use client";

import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { getAuthErrorMessage, isInvalidRefreshTokenError } from "@/lib/auth-errors";
import { safeReturnPath } from "@/lib/utils";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [nextPath, setNextPath] = useState("/");
  const [authReady, setAuthReady] = useState(false);
  const submitLock = useRef(false);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const destination = safeReturnPath(params.get("next"), window.location.origin, "/");
    setNextPath(destination);
    if (params.get("error") === "confirmation") {
      setError("That confirmation link could not be verified. Request a new link or sign in if your email is already confirmed.");
    }
    if (!isSupabaseConfigured()) {
      setAuthReady(true);
      return () => { active = false; };
    }
    void createClient().auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return;
      if (sessionError) throw sessionError;
      if (data.session) router.replace(destination);
      else setAuthReady(true);
    }).catch((cause: unknown) => {
      if (!active) return;
      if (isInvalidRefreshTokenError(cause)) {
        void createClient().auth.signOut({ scope: "local" }).then(({ error: signOutError }) => {
          if (signOutError) {
            console.error("Could not clear an invalid SHOPSEE browser session:", signOutError.message);
            setError("Your saved sign-in session could not be cleared. Please clear this site's browser data and try again.");
          }
          setAuthReady(true);
        }).catch((signOutCause: unknown) => {
          console.error("Could not clear an invalid SHOPSEE browser session.", signOutCause);
          setError("Your saved sign-in session could not be cleared. Please clear this site's browser data and try again.");
          setAuthReady(true);
        });
        return;
      }
      setError(getAuthErrorMessage(cause, "sign-in"));
      setAuthReady(true);
    });
    return () => { active = false; };
  }, [router]);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    if (!isSupabaseConfigured()) { setError("Sign-in is unavailable until Supabase is configured. See the setup guide."); return; }
    if (submitLock.current) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError("Enter a valid email address."); return; }
    if (password.length < 8) { setError("Your password must be at least 8 characters."); return; }
    submitLock.current = true;
    setBusy(true);
    try {
      const { error: authError } = await createClient().auth.signInWithPassword({ email: email.trim(), password });
      if (authError) throw authError;
      const destination = safeReturnPath(new URLSearchParams(window.location.search).get("next"), window.location.origin, "/");
      router.replace(destination);
    } catch (cause) {
      setError(getAuthErrorMessage(cause, "sign-in"));
    } finally {
      submitLock.current = false;
      setBusy(false);
    }
  };

  if (!authReady) return <div className="form-shell auth-shell empty-state loading-state" role="status">Checking your sign-in…</div>;

  return <section className="form-shell auth-shell" aria-labelledby="login-heading">
    <Link href="/" className="auth-brand" aria-label="SHOPSEE home"><span className="brand-mark">s</span><span>shopsee</span><span className="brand-dot">.</span></Link>
    <p className="eyebrow">Good to have you back</p><h1 id="login-heading">Welcome back.</h1><p>Sign in to find your orders, saved things, and all the good stuff.</p>
    <form onSubmit={submit}>
      <div className="form-field"><label htmlFor="email">Email address</label><input id="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></div>
      <div className="form-field">
        <label htmlFor="password">Password</label>
        <div className="password-field">
          <input id="password" type={showPassword ? "text" : "password"} autoComplete="current-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} />
          <button type="button" className="password-toggle" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>
            {showPassword ? <Eye size={18} aria-hidden="true" /> : <EyeOff size={18} aria-hidden="true" />}
          </button>
        </div>
      </div>
      <p className="auth-forgot"><Link href="/forgot-password">Forgot password?</Link></p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button-primary button-full" disabled={busy} aria-busy={busy}>{busy ? "Logging you in…" : "Log in"}</button>
    </form>
    <p className="auth-switch">Don&apos;t have an account? <Link href={`/signup?next=${encodeURIComponent(nextPath)}`}>Create your account</Link></p>
  </section>;
}
