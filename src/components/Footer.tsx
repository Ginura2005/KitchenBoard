import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { subscribeNewsletter } from "../api/client";

export function Footer() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "ok" | "err">("idle");
  const [busy, setBusy] = useState(false);

  const onSubscribe = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatus("idle");
    try {
      await subscribeNewsletter(email.trim());
      setStatus("ok");
      setEmail("");
    } catch {
      setStatus("err");
    } finally {
      setBusy(false);
    }
  };

  return (
    <footer className="mt-16 border-t border-outline-variant/40 bg-surface-container-highest pb-20 text-sm text-on-surface-variant md:pb-0">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-6 py-8 md:px-12">
        <form
          onSubmit={(e) => void onSubscribe(e)}
          className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between"
        >
          <div>
            <p className="font-hand text-2xl text-on-surface">
              Monthly fridge letter
            </p>
            <p className="mt-1 max-w-md text-sm opacity-80">
              Top pins and kitchen notes — once a month. Unsubscribe anytime
              from your profile.
            </p>
          </div>
          <div className="flex w-full max-w-md flex-col gap-2 sm:flex-row">
            <label className="sr-only" htmlFor="newsletter-email">
              Email
            </label>
            <input
              id="newsletter-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@kitchen.example"
              className="w-full rounded-lg border border-outline-variant/50 bg-white px-3 py-2 text-on-surface"
            />
            <button
              type="submit"
              disabled={busy}
              className="shrink-0 rounded-lg bg-accent-green px-4 py-2 font-bold text-white disabled:opacity-60"
            >
              Subscribe
            </button>
          </div>
        </form>
        {status === "ok" && (
          <p className="text-sm font-semibold text-accent-green-dark">
            You&apos;re on the list — see you next month.
          </p>
        )}
        {status === "err" && (
          <p className="text-sm font-semibold text-error">
            Couldn&apos;t subscribe right now. Try again shortly.
          </p>
        )}

        <div className="flex flex-col items-center justify-between gap-4 border-t border-outline-variant/30 pt-6 md:flex-row">
          <p className="opacity-80">
            © 2026 KitchenBoard — Crafted with morning optimism.
          </p>
          <div className="flex items-center gap-6">
            <Link
              to="/library"
              className="opacity-80 transition-opacity hover:opacity-100"
            >
              Library
            </Link>
            <Link
              to="/profile"
              className="opacity-80 transition-opacity hover:opacity-100"
            >
              Profile
            </Link>
            <a
              href="/rules/index.html"
              className="opacity-80 transition-opacity hover:opacity-100"
            >
              Kitchen Rules
            </a>
          </div>
          <img
            src="/kitchenboard-logo.png"
            alt="KitchenBoard"
            className="h-10 w-auto object-contain opacity-90"
          />
        </div>
      </div>
    </footer>
  );
}
