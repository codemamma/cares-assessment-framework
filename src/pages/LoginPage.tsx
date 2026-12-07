import { FormEvent, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase, getAuthLevel } from "@/lib/supabase";
import { Button } from "@/components/shared/Button";
import {
  AuthLayout,
  FormError,
  FormNotice,
  inputClass,
  labelClass,
} from "@/components/auth/AuthLayout";

type Mode = "login" | "forgot";

export default function LoginPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Already signed in? Skip ahead.
  useEffect(() => {
    getAuthLevel().then((level) => {
      if (level === "aal2") navigate("/dashboard", { replace: true });
      else if (level === "aal1") navigate("/login/mfa", { replace: true });
    });
  }, [navigate]);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setBusy(false);
    if (error) {
      setError("Invalid email or password.");
      return;
    }
    navigate("/login/mfa", { replace: true });
  }

  async function handleForgot(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth/set-password`,
    });
    setBusy(false);
    if (error && error.status === 429) {
      setError("Too many requests. Please wait a few minutes and try again.");
      return;
    }
    // Same message whether or not the account exists.
    setNotice("If that email has a dashboard account, a reset link is on its way.");
  }

  return (
    <AuthLayout
      title={mode === "login" ? "Dashboard sign in" : "Reset your password"}
      subtitle={
        mode === "login"
          ? "Author dashboard. Password and authenticator code required."
          : "We'll email you a link to set a new password."
      }
    >
      <form
        onSubmit={mode === "login" ? handleLogin : handleForgot}
        className="flex flex-col gap-4"
      >
        <div>
          <label htmlFor="email" className={labelClass}>
            Email
          </label>
          <input
            id="email"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
          />
        </div>

        {mode === "login" && (
          <div>
            <label htmlFor="password" className={labelClass}>
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClass}
            />
          </div>
        )}

        <FormError message={error} />
        <FormNotice message={notice} />

        <Button type="submit" disabled={busy} className="w-full hover:scale-100">
          {busy
            ? "Please wait…"
            : mode === "login"
              ? "Sign in"
              : "Send reset link"}
        </Button>

        <button
          type="button"
          onClick={() => {
            setMode(mode === "login" ? "forgot" : "login");
            setError(null);
            setNotice(null);
          }}
          className="text-sm text-slate-400 hover:text-white transition-colors"
        >
          {mode === "login" ? "Forgot password?" : "Back to sign in"}
        </button>
      </form>
    </AuthLayout>
  );
}
