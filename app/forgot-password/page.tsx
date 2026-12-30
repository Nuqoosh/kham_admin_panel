"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Mail } from "lucide-react";
import { authApi } from "@/lib/api";
import { getFormErrorMessage } from "@/lib/form";
import { Button } from "@/components/ui/button";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await authApi.forgotPassword({ email: email.trim() });
      setSent(true);
    } catch (err) {
      setError(
        getFormErrorMessage(
          err,
          "Password recovery is unavailable right now. Please try again later.",
        ),
      );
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
            Forgot password
          </h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Enter your CRM email. If the account exists, a reset link will be
            sent.
          </p>

          {sent ? (
            <p className="mt-8 text-sm leading-relaxed text-ink/80">
              If this email is registered, a password reset link will be sent.
              Check your inbox, then open the link to choose a new password.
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
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="username"
                    placeholder="admin@example.com"
                    className="h-12 w-full rounded-xl border border-border bg-paper pl-11 pr-4 text-sm text-ink outline-none transition-colors placeholder:text-muted-foreground/70 focus-visible:border-olive/40 focus-visible:ring-2 focus-visible:ring-olive/15"
                  />
                </div>
              </div>
            </div>
          )}

          {error ? <p className="mt-4 text-sm text-destructive">{error}</p> : null}

          {!sent ? (
            <Button
              type="submit"
              size="lg"
              className="mt-8 w-full tracking-[0.2em]"
              disabled={busy}
            >
              {busy ? "Sending…" : "Send reset link"}
              {!busy ? <ArrowRight className="size-4" strokeWidth={2} /> : null}
            </Button>
          ) : null}

          <Link
            href="/login"
            className="mt-6 text-sm text-muted-brown transition-colors hover:text-ink"
          >
            Back to sign in
          </Link>
        </form>
      </div>
    </div>
  );
}
