import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isInvalidRefreshTokenError } from "@/lib/auth-errors";
import HomeContent from "@/components/home-content";

export default async function HomePage() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error && error.name !== "AuthSessionMissingError" && !isInvalidRefreshTokenError(error)) throw error;
  if (!user) redirect("/login");
  return <HomeContent />;
}
