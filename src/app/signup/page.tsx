"use client";

import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { getAuthErrorMessage } from "@/lib/auth-errors";
import { safeReturnPath } from "@/lib/utils";

export default function SignupPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [nextPath, setNextPath] = useState("/");
  const submitLock = useRef(false);

  useEffect(() => {
    setNextPath(safeReturnPath(new URLSearchParams(window.location.search).get("next"), window.location.origin, "/"));
  }, []);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(""); setMessage("");
    if (!isSupabaseConfigured()) { setError("Account creation is unavailable until Supabase is configured. See the setup guide."); return; }
    if (submitLock.current) return;
    if (name.trim().length < 2) { setError("Please enter your name."); return; }
    if (password.length < 8) { setError("Choose a password with at least 8 characters."); return; }
    if (password !== confirmPassword) { setError("Your passwords do not match."); return; }
    submitLock.current = true;
    setBusy(true);
    try {
      const destination = safeReturnPath(new URLSearchParams(window.location.search).get("next"), window.location.origin, "/");
      const callbackUrl = new URL("/auth/callback", window.location.origin);
      callbackUrl.searchParams.set("next", destination);
      const { data, error: authError } = await createClient().auth.signUp({
        email: email.trim(),
        password,
        options: { data: { full_name: name.trim() }, emailRedirectTo: callbackUrl.toString() },
      });
      if (authError) throw authError;
      if (!data.session) {
        setMessage("Almost there! Check your email and confirm your address to finish creating your account.");
      } else {
        router.replace(destination);
      }
    } catch (cause) {
      setError(getAuthErrorMessage(cause, "sign-up"));
    } finally {
      submitLock.current = false;
      setBusy(false);
    }
  };

  return <section className="form-shell auth-shell" aria-labelledby="signup-heading">
    <Link href="/" className="auth-brand" aria-label="SHOPSEE home"><span className="brand-mark">s</span><span>shopsee</span><span className="brand-dot">.</span></Link>
    <p className="eyebrow">A good place to start</p><h1 id="signup-heading">Make yourself at home.</h1><p>Create an account to keep your orders and favourite finds together.</p>
    <form onSubmit={submit}>
      <div className="form-field"><label htmlFor="name">Full name</label><input id="name" autoComplete="name" required minLength={2} value={name} onChange={(event) => setName(event.target.value)} /></div>
      <div className="form-field"><label htmlFor="email">Email address</label><input id="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></div>
      <div className="form-field">
        <label htmlFor="password">Password</label>
        <div className="password-field">
          <input id="password" type={showPassword ? "text" : "password"} autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} aria-describedby="password-help" />
          <button type="button" className="password-toggle" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>
            {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        </div>
        <small id="password-help" className="auth-help">Use at least 8 characters.</small>
      </div>
      <div className="form-field">
        <label htmlFor="confirm-password">Confirm password</label>
        <div className="password-field">
          <input id="confirm-password" type={showConfirmPassword ? "text" : "password"} autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
          <button type="button" className="password-toggle" aria-label={showConfirmPassword ? "Hide confirmation password" : "Show confirmation password"} aria-pressed={showConfirmPassword} onClick={() => setShowConfirmPassword((visible) => !visible)}>
            {showConfirmPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        </div>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}{message && <p className="form-success" role="status">{message}</p>}
      <button className="button-primary button-full" disabled={busy} aria-busy={busy}>{busy ? "Creating your account…" : "Create account"}</button>
    </form>
    <p className="auth-switch">Already have an account? <Link href={`/login?next=${encodeURIComponent(nextPath)}`}>Log in</Link></p>
  </section>;
}
