import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeReturnPath } from "@/lib/utils";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  const linkType = params.get("type");
  const accessToken = params.get("access_token");
  const refreshToken = params.get("refresh_token");
  const requestedPath = params.get("next");
  const isPasswordRecovery = linkType === "recovery" || requestedPath === "/reset-password";
  const nextPath = safeReturnPath(requestedPath, request.url, isPasswordRecovery ? "/reset-password" : "/");

  if (code || (isPasswordRecovery && tokenHash && linkType === "recovery") ||
    (isPasswordRecovery && accessToken && refreshToken && linkType === "recovery")) {
    const supabase = await createClient();
    let authError: Error | null = null;
    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      authError = error;
    } else if (tokenHash && linkType === "recovery") {
      const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "recovery" });
      authError = error;
    } else if (accessToken && refreshToken && linkType === "recovery") {
      const { error } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
      authError = error;
    }

    if (!authError) return NextResponse.redirect(new URL(nextPath, request.url));
    console.error(isPasswordRecovery ? "Password recovery callback failed:" : "Email confirmation failed:", authError.message);
  }

  if (isPasswordRecovery) {
    const resetUrl = new URL("/reset-password", request.url);
    if (code || tokenHash || accessToken || refreshToken || params.has("error") || params.has("error_description") || params.has("error_code")) {
      resetUrl.searchParams.set("error", "invalid_link");
    }
    return NextResponse.redirect(resetUrl);
  }

  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("error", "confirmation");
  loginUrl.searchParams.set("next", nextPath);
  return NextResponse.redirect(loginUrl);
}
