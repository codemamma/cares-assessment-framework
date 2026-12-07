import { FormEvent, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/shared/Button";
import {
  AuthLayout,
  FormError,
  inputClass,
  labelClass,
} from "@/components/auth/AuthLayout";

// Only these internal paths may be used as ?next= (no open redirects).
const ALLOWED_NEXT = ["/dashboard", "/auth/set-password"];

type Stage =
  | { kind: "loading" }
  | { kind: "enroll"; factorId: string; qrCode: string; secret: string }
  | { kind: "verify"; factorId: string }
  | { kind: "error"; message: string };

export default function MfaPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const nextParam = params.get("next") ?? "";
  const next = ALLOWED_NEXT.includes(nextParam) ? nextParam : "/dashboard";

  const [stage, setStage] = useState<Stage>({ kind: "loading" });
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSecret, setShowSecret] = useState(false);
  const started = useRef(false); // StrictMode runs effects twice; enroll only once

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    (async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) {
        navigate("/login", { replace: true });
        return;
      }

      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aal?.currentLevel === "aal2") {
        navigate(next, { replace: true });
        return;
      }

      const { data: factors, error: listErr } = await supabase.auth.mfa.listFactors();
      if (listErr || !factors) {
        setStage({ kind: "error", message: "Could not load your authenticator settings." });
        return;
      }

      const verified = factors.totp.find((f) => f.status === "verified");
      if (verified) {
        setStage({ kind: "verify", factorId: verified.id });
        return;
      }

      // First login: clear any half-finished enrollment, then enroll a new one.
      for (const f of factors.all) {
        if (f.factor_type === "totp" && f.status === "unverified") {
          await supabase.auth.mfa.unenroll({ factorId: f.id });
        }
      }
      const { data: enrolled, error: enrollErr } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: `Authenticator ${new Date().toISOString().slice(0, 10)}`,
      });
      if (enrollErr || !enrolled) {
        setStage({ kind: "error", message: "Could not start authenticator setup. Please try again." });
        return;
      }
      setStage({
        kind: "enroll",
        factorId: enrolled.id,
        qrCode: enrolled.totp.qr_code,
        secret: enrolled.totp.secret,
      });
    })();
  }, [navigate, next]);

  async function handleVerify(e: FormEvent) {
    e.preventDefault();
    if (stage.kind !== "enroll" && stage.kind !== "verify") return;
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.mfa.challengeAndVerify({
      factorId: stage.factorId,
      code: code.replace(/\s/g, ""),
    });
    setBusy(false);
    if (error) {
      setError("That code didn't work. Check your authenticator app and try again.");
      setCode("");
      return;
    }
    navigate(next, { replace: true });
  }

  async function handleSignOut() {
    await supabase.auth.signOut({ scope: "local" });
    navigate("/login", { replace: true });
  }

  const title =
    stage.kind === "enroll" ? "Set up two-factor sign in" : "Enter your authenticator code";
  const subtitle =
    stage.kind === "enroll"
      ? "Scan the QR code with an authenticator app (Google Authenticator, 1Password, Authy…), then enter the 6-digit code it shows."
      : "Open your authenticator app and enter the 6-digit code for the CARES dashboard.";

  return (
    <AuthLayout title={title} subtitle={stage.kind === "loading" ? undefined : subtitle}>
      {stage.kind === "loading" && (
        <div className="flex justify-center py-8">
          <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {stage.kind === "error" && (
        <div className="flex flex-col gap-4">
          <FormError message={stage.message} />
          <Button variant="secondary" onClick={handleSignOut} className="w-full">
            Back to sign in
          </Button>
        </div>
      )}

      {(stage.kind === "enroll" || stage.kind === "verify") && (
        <form onSubmit={handleVerify} className="flex flex-col gap-4">
          {stage.kind === "enroll" && (
            <div className="flex flex-col items-center gap-3">
              <div className="bg-white rounded-xl p-3">
                <img src={stage.qrCode} alt="Authenticator QR code" className="w-48 h-48" />
              </div>
              <button
                type="button"
                onClick={() => setShowSecret((s) => !s)}
                className="text-xs text-slate-400 hover:text-white transition-colors"
              >
                {showSecret ? "Hide setup key" : "Can't scan? Show setup key"}
              </button>
              {showSecret && (
                <code className="text-xs text-slate-200 bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 break-all select-all">
                  {stage.secret}
                </code>
              )}
            </div>
          )}

          <div>
            <label htmlFor="code" className={labelClass}>
              6-digit code
            </label>
            <input
              id="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9 ]{6,7}"
              maxLength={7}
              required
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className={`${inputClass} tracking-[0.4em] text-center text-lg`}
            />
          </div>

          <FormError message={error} />

          <Button type="submit" disabled={busy} className="w-full hover:scale-100">
            {busy ? "Checking…" : stage.kind === "enroll" ? "Confirm and continue" : "Verify"}
          </Button>

          <button
            type="button"
            onClick={handleSignOut}
            className="text-sm text-slate-400 hover:text-white transition-colors"
          >
            Use a different account
          </button>
        </form>
      )}
    </AuthLayout>
  );
}
