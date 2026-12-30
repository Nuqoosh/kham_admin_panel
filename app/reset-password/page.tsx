"use client";

import { Suspense, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { authApi } from "@/lib/api";
import { getFormErrorMessage } from "@/lib/form";
import { Button } from "@/components/ui/button";

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="grid min-h-screen place-items-center bg-cream text-muted-foreground">
          <p className="text-xs uppercase tracking-[0.2em]">Loading KHAM…</p>
        </div>
      }
    >
      <ResetPasswordContent />
    </Suspense>
  );
}

function ResetPasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const queryToken = (searchParams.get("token") ?? "").trim();
  const queryEmail = (searchParams.get("email") ?? "").trim();
  const storedToken =
    typeof window === "undefined"
      ? ""
      : (window.sessionStorage.getItem("kham_crm_reset_token") ?? "");
  const storedEmail =
    typeof window === "undefined"
      ? ""
      : (window.sessionStorage.getItem("kham_crm_reset_email") ?? "");
  const token = queryToken || storedToken;
  const email = queryEmail || storedEmail;

  useEffect(() => {
    if (queryToken) {
      window.sessionStorage.setItem("kham_crm_reset_token", queryToken);
    }
    if (queryEmail) {
      window.sessionStorage.setItem("kham_crm_reset_email", queryEmail);
    }
    if (queryToken || queryEmail) {
      router.replace("/reset-password");
    }
  }, [queryEmail, queryToken, router]);

  const linkReady = Boolean(token && email);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!linkReady) {
      setError("This reset link is missing a token or email.");
      return;
    }
    if (password.length < 12) {
      setError("Password must be at least 12 characters.");
      return;
    }
    if (password !== passwordConfirmation) {
      setError("Password confirmation does not match.");
      return;
    }

    setBusy(true);
    try {
      await authApi.resetPassword({
        email,
        token,
        password,
        password_confirmation: passwordConfirmation,
      });
      setPassword("");
      setPasswordConfirmation("");
      window.sessionStorage.removeItem("kham_crm_reset_token");
      window.sessionStorage.removeItem("kham_crm_reset_email");
      setDone(true);
    } catch (err) {
      setError(getFormErrorMessage(err, "Could not reset your password."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen place-items-center bg-cream px-4 py-10">
      <div className="grid w-full max-w-[920px] overflow-hidden rounded-[1.75rem] bg-paper shadow-[0_24px_60px_-28px_rgba(28,25,22,0.35)] ring-1 ring-border md:grid-cols-[minmax(0,0.95fr)_minmax(0,1.15fr)]">
        <aside className="relative hidden min-h-[34rem] overflow-hidden bg-[#f3eee5] md:block">
          <Image
            src="/cairo-edit.jpg"
            alt=""
            fill
            priority
            sizes="(min-width: 768px) 45vw, 0px"
            className="object-cover object-center opacity-90"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-ink/70 via-ink/30 to-ink/15" />
          <div className="relative z-10 flex h-full flex-col justify-end px-10 pb-12 pt-12">
            <div className="max-w-[16rem]">
              <p className="font-display text-[2.75rem] leading-none tracking-[0.14em] text-cream">
                KHAM
                <sup className="ms-0.5 text-[0.45em] tracking-normal">®</sup>
              </p>
              <p className="mt-3 text-[0.68rem] font-medium uppercase tracking-[0.42em] text-cream/75">
                Cairo · Admin
              </p>
            </div>
          </div>
        </aside>

        <form
          onSubmit={onSubmit}
          className="flex flex-col justify-center bg-[#fcfaf6] px-7 py-10 sm:px-12 sm:py-14"
        >
          <h1 className="font-display text-[2.35rem] leading-none tracking-tight text-ink">
            Reset password
          </h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Choose a new CRM password with at least 12 characters.
          </p>

          {done ? (
            <p className="mt-8 text-sm leading-relaxed text-ink/80">
              Password reset successfully. Please sign in with your new password.
            </p>
          ) : !linkReady ? (
            <p className="mt-8 text-sm leading-relaxed text-destructive">
              This reset link is incomplete or expired. Request a new link from
              the forgot password page.
            </p>
          ) : (
            <div className="mt-9 space-y-5">
              <div className="space-y-2">
                <label
                  htmlFor="email"
                  className="block text-[0.68rem] font-medium uppercase tracking-[0.18em] text-muted-brown"
                >
                  Email
                </label>
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
                    strokeWidth={1.75}
                  />
                  <input
                    id="email"
                    type="email"
                    required
                    readOnly
                    value={email}
                    autoComplete="username"
                    className="h-12 w-full rounded-xl border border-border bg-paper pl-11 pr-4 text-sm text-ink outline-none transition-colors placeholder:text-muted-foreground/70 focus-visible:border-olive/40 focus-visible:ring-2 focus-visible:ring-olive/15"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="password"
                  className="block text-[0.68rem] font-medium uppercase tracking-[0.18em] text-muted-brown"
                >
                  New password
                </label>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
                    strokeWidth={1.75}
                  />
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={12}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="new-password"
                    className="h-12 w-full rounded-xl border border-border bg-paper py-2 pr-11 pl-11 text-sm text-ink outline-none transition-colors placeholder:text-muted-foreground/70 focus-visible:border-olive/40 focus-visible:ring-2 focus-visible:ring-olive/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute top-1/2 right-3 -translate-y-1/2 rounded-md p-1 text-muted-foreground transition-colors hover:text-ink"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? (
                      <EyeOff className="size-4" strokeWidth={1.75} />
                    ) : (
                      <Eye className="size-4" strokeWidth={1.75} />
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="password_confirmation"
                  className="block text-[0.68rem] font-medium uppercase tracking-[0.18em] text-muted-brown"
                >
                  Confirm password
                </label>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
                    strokeWidth={1.75}
                  />
                  <input
                    id="password_confirmation"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={12}
                    value={passwordConfirmation}
                    onChange={(e) => setPasswordConfirmation(e.target.value)}
                    autoComplete="new-password"
                    className="h-12 w-full rounded-xl border border-border bg-paper py-2 pl-11 pr-4 text-sm text-ink outline-none transition-colors placeholder:text-muted-foreground/70 focus-visible:border-olive/40 focus-visible:ring-2 focus-visible:ring-olive/15"
                  />
                </div>
              </div>
            </div>
          )}

          {error ? <p className="mt-4 text-sm text-destructive">{error}</p> : null}

          {!done && linkReady ? (
            <Button
              type="submit"
              size="lg"
              className="mt-8 w-full tracking-[0.2em]"
              disabled={busy}
            >
              {busy ? "Saving…" : "Reset password"}
              {!busy ? <ArrowRight className="size-4" strokeWidth={2} /> : null}
            </Button>
          ) : null}

          <div className="mt-6 flex flex-wrap gap-4 text-sm">
            <Link
              href="/login"
              className="text-muted-brown transition-colors hover:text-ink"
            >
              Back to sign in
            </Link>
            <Link
              href="/forgot-password"
              className="text-muted-brown transition-colors hover:text-ink"
            >
              Request a new link
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}
