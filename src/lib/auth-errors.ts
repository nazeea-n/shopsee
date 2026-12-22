type AuthOperation = "sign-in" | "sign-up";

export function isInvalidRefreshTokenError(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  const code = error && typeof error === "object" && "code" in error && typeof error.code === "string"
    ? error.code.toLowerCase()
    : "";
  const normalizedMessage = message.toLowerCase();

  return ["refresh_token_not_found", "refresh_token_already_used", "session_expired"].includes(code)
    || normalizedMessage.includes("invalid refresh token")
    || /refresh token.*(not found|missing|expired|already used)/i.test(message);
}

export function getAuthErrorMessage(error: unknown, operation: AuthOperation) {
  const message = error instanceof Error ? error.message : "";
  const code = error && typeof error === "object" && "code" in error && typeof error.code === "string"
    ? error.code
    : "";
  const normalized = `${code} ${message}`.toLowerCase();

  if (normalized.includes("email_not_confirmed") || normalized.includes("email not confirmed")) {
    return "Please confirm your email address before signing in. Check your inbox for the confirmation link.";
  }
  if (operation === "sign-in" && (
    normalized.includes("invalid_credentials") ||
    normalized.includes("invalid login credentials") ||
    normalized.includes("invalid email or password")
  )) {
    return "The email or password is incorrect. Check your details and try again.";
  }
  if (operation === "sign-up" && (
    normalized.includes("user_already_exists") ||
    normalized.includes("email_exists") ||
    normalized.includes("user already registered") ||
    normalized.includes("already been registered")
  )) {
    return "An account with this email may already exist. Try signing in instead.";
  }
  if (normalized.includes("too_many_requests") || normalized.includes("rate limit") || normalized.includes("too many requests")) {
    return "There have been too many attempts. Please wait a few minutes and try again.";
  }

  return message || (operation === "sign-in"
    ? "We couldn't sign you in. Please check your connection and try again."
    : "We couldn't create your account. Please check your connection and try again.");
}
