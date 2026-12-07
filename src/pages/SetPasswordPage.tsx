import { FormEvent, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/shared/Button";
import {
  AuthLayout,
  FormError,
  inputClass,
  labelClass,
} from "@/components/auth/AuthLayout";

const MIN_LENGTH = 12;

type Stage = "loading" | "ready" | "invalid";

// Invite and password-reset links land here. The Supabase client reads the
// session from the URL (detectSessionInUrl), then the user picks a password.
export default function SetPasswordPage() {
  const navigate = useNavigate();
  const [stage, setStage] = useState<Stage>("loading");
  const [linkError, setLinkError] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Supabase puts link errors in the hash, e.g. #error_code=otp_expired
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const errCode = hash.get("error_code");
    if (errCode) {
      setLinkError(
        errCode === "otp_expired"
          ? "This link has expired. Ask for a new invite, or use “Forgot password?” on the sign-in page."
          : "This link is invalid or has already been used.",
      );
      setStage("invalid");
      return;
    }

    // getSession waits for the client to finish reading the URL.
    supabase.auth.getSession().then(({ data }) => {
      setStage(data.session ? "ready" : "invalid");
    });
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < MIN_LENGTH) {
      setError(`Use at least ${MIN_LENGTH} characters.`);
      return;
    }
    if (password !== confirm) {
      setError("The two passwords don't match.");
      return;
    }

    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);

    if (error) {
      // Users who already have an authenticator must enter a code first.
      if (error.code === "insufficient_aal") {
        navigate("/login/mfa?next=/auth/set-password", { replace: true });
        return;
      }
      if (error.code === "same_password") {
        setError("Choose a password different from your current one.");
        return;
      }
      if (error.code === "weak_password") {
        setError("That password is too weak. Try a longer one.");
        return;
      }
      setError("Could not set your password. Please try again.");
      return;
    }

    // New users go on to authenticator setup; existing users to the code screen.
    navigate("/login/mfa", { replace: true });
  }

  return (
    <AuthLayout
      title="Set your password"
      subtitle={stage === "ready" ? `At least ${MIN_LENGTH} characters.` : undefined}
    >
      {stage === "loading" && (
        <div className="flex justify-center py-8">
          <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {stage === "invalid" && (
        <div className="flex flex-col gap-4">
          <FormError
            message={linkError ?? "This link is invalid or has expired. Open the latest email link, or request a new one."}
          />
          <Link
            to="/login"
            className="text-center text-sm text-slate-400 hover:text-white transition-colors"
          >
            Go to sign in
          </Link>
        </div>
      )}

      {stage === "ready" && (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <label htmlFor="new-password" className={labelClass}>
              New password
            </label>
            <input
              id="new-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={MIN_LENGTH}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="confirm-password" className={labelClass}>
              Confirm password
            </label>
            <input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={MIN_LENGTH}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className={inputClass}
            />
          </div>

          <FormError message={error} />

          <Button type="submit" disabled={busy} className="w-full hover:scale-100">
            {busy ? "Saving…" : "Save password"}
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
