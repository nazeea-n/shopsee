"use client";

import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

const invalidResetLinkMessage = "This password reset link is invalid, expired, or already used. Request a new one to continue.";

function resetErrorMessage(cause: unknown) {
  const message = cause instanceof Error ? cause.message : "";
  if (!message || /expired|invalid|otp|verifier|recovery|code|pkce|session missing/i.test(message)) return invalidResetLinkMessage;
  return message;
}

function removeRecoveryTokensFromUrl() {
  const url = new URL(window.location.href);
  url.hash = "";
  for (const key of ["code", "token_hash", "type", "error", "error_code", "error_description"]) {
    url.searchParams.delete(key);
  }
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}`);
}

export default function ResetPasswordPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const [updated, setUpdated] = useState(false);
  const [busy, setBusy] = useState(false);
  const submitLock = useRef(false);
  const recoverySessionCheck = useRef<Promise<{ hasSession: boolean; error?: string }> | null>(null);

  useEffect(() => {
    let active = true;
    if (!recoverySessionCheck.current) {
      recoverySessionCheck.current = (async () => {
        try {
          if (!isSupabaseConfigured()) {
            return { hasSession: false, error: "Password recovery is unavailable until Supabase is configured." };
          }

          const searchParams = new URLSearchParams(window.location.search);
          if (["error", "error_code", "error_description"].some((key) => searchParams.has(key))) {
            return { hasSession: false, error: invalidResetLinkMessage };
          }

          const supabase = createClient();
          const hashParams = new URLSearchParams(window.location.hash.slice(1));
          const accessToken = hashParams.get("access_token");
          const refreshToken = hashParams.get("refresh_token");
          const hashType = hashParams.get("type");
          if (accessToken && refreshToken && (!hashType || hashType === "recovery")) {
            const { data, error: sessionError } = await supabase.auth.setSession({
              access_token: accessToken,
              refresh_token: refreshToken,
            });
            if (sessionError) throw sessionError;
            if (!data.session) throw new Error(invalidResetLinkMessage);
            removeRecoveryTokensFromUrl();
            return { hasSession: true };
          }

          const tokenHash = searchParams.get("token_hash");
          if (tokenHash && searchParams.get("type") === "recovery") {
            const { data, error: verifyError } = await supabase.auth.verifyOtp({
              token_hash: tokenHash,
              type: "recovery",
            });
            if (verifyError) throw verifyError;
            if (!data.session) throw new Error(invalidResetLinkMessage);
            removeRecoveryTokensFromUrl();
            return { hasSession: true };
          }

          const { data, error: sessionError } = await supabase.auth.getSession();
          if (sessionError) throw sessionError;
          if (!data.session) return { hasSession: false, error: invalidResetLinkMessage };
          removeRecoveryTokensFromUrl();
          return { hasSession: true };
        } catch (cause: unknown) {
          return { hasSession: false, error: resetErrorMessage(cause) };
        }
      })();
    }

    const sessionCheck = recoverySessionCheck.current;
    if (!sessionCheck) return () => { active = false; };
    void sessionCheck.then((result) => {
      if (!active) return;
      setHasSession(result.hasSession);
      if (result.error) setError(result.error);
    }).finally(() => {
      if (active) setReady(true);
    });
    return () => { active = false; };
  }, []);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    if (submitLock.current) return;
    if (password.length < 8) { setError("Choose a password with at least 8 characters."); return; }
    if (password !== confirmPassword) { setError("Your passwords do not match."); return; }
    submitLock.current = true;
    setBusy(true);
    try {
      const { error: updateError } = await createClient().auth.updateUser({ password });
      if (updateError) throw updateError;
      setUpdated(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update your password. Request a new reset link and try again.");
    } finally {
      submitLock.current = false;
      setBusy(false);
    }
  };

  const returnToLogin = async () => {
    if (submitLock.current) return;
    submitLock.current = true;
    setBusy(true);
    setError("");
    try {
      const { error: signOutError } = await createClient().auth.signOut({ scope: "local" });
      if (signOutError) throw signOutError;
      router.replace("/login");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your password was updated, but this session could not be signed out.");
    } finally {
      submitLock.current = false;
      setBusy(false);
    }
  };

  return <section className="form-shell auth-shell" aria-labelledby="reset-heading">
    <Link href="/" className="auth-brand" aria-label="SHOPSEE home"><span className="brand-mark">s</span><span>shopsee</span><span className="brand-dot">.</span></Link>
    <p className="eyebrow">Account recovery</p>
    <h1 id="reset-heading">Choose a new password.</h1>
    {!ready ? <div className="empty-state loading-state" role="status">Checking your reset link…</div>
      : updated ? <>
        <p className="form-success" role="status">Your password has been updated. Sign in using your new password.</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button type="button" className="button-primary button-full" disabled={busy} onClick={returnToLogin} aria-busy={busy}>
          {busy ? "Signing out…" : "Return to Login"}
        </button>
      </> : !hasSession ? <>
        {error && <p className="form-error" role="alert">{error}</p>}
        <Link href="/forgot-password" className="button-primary button-full">Request a new reset link</Link>
      </> : <form onSubmit={submit}>
        <div className="form-field">
          <label htmlFor="new-password">New password</label>
          <div className="password-field">
            <input id="new-password" type={showPassword ? "text" : "password"} autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} />
            <button type="button" className="password-toggle" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>
              {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
            </button>
          </div>
        </div>
        <div className="form-field">
          <label htmlFor="confirm-new-password">Confirm new password</label>
          <div className="password-field">
            <input id="confirm-new-password" type={showConfirmPassword ? "text" : "password"} autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
            <button type="button" className="password-toggle" aria-label={showConfirmPassword ? "Hide confirmation password" : "Show confirmation password"} aria-pressed={showConfirmPassword} onClick={() => setShowConfirmPassword((visible) => !visible)}>
              {showConfirmPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
            </button>
          </div>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button-primary button-full" disabled={busy} aria-busy={busy}>{busy ? "Updating password…" : "Update password"}</button>
      </form>}
    {!updated && <p className="auth-switch"><Link href="/login">Back to log in</Link></p>}
  </section>;
}
