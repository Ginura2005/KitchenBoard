import { Link, Navigate, useLocation } from "react-router-dom";
import {
  SignIn,
  SignedIn,
  SignedOut,
} from "@clerk/clerk-react";
import { useRecipes } from "../context/RecipeContext";
import { Icon } from "../components/Icon";

export function Login() {
  const { isLoggedIn, loading } = useRecipes();
  const location = useLocation();
  const from =
    (location.state as { from?: { pathname?: string } } | null)?.from
      ?.pathname ?? "/";

  if (!loading && isLoggedIn) {
    return <Navigate to={from === "/login" ? "/" : from} replace />;
  }

  return (
    <main className="fridge-texture mx-auto flex w-full max-w-lg flex-col items-center px-4 py-12 md:px-12">
      <div className="pastel-mint sticky-note relative w-full rotate-[-1deg] rounded-xl p-6 shadow-lg md:p-8">
        <div className="magnet mag-green" />
        <div className="mb-6 flex flex-col items-center text-center">
          <img
            src="/kitchenboard-logo.png"
            alt="KitchenBoard"
            className="mb-4 h-14 w-auto object-contain"
          />
          <h1 className="font-hand text-3xl font-semibold text-on-surface md:text-4xl">
            Come into the kitchen
          </h1>
          <p className="mt-2 text-sm text-on-surface-variant">
            Sign in with Google to pin recipes, vote, and (if you&apos;re an
            admin) approve the fridge.
          </p>
        </div>

        <SignedOut>
          <div className="flex justify-center">
            <SignIn
              routing="hash"
              forceRedirectUrl={from === "/login" ? "/" : from}
              signUpForceRedirectUrl={from === "/login" ? "/" : from}
              appearance={{
                elements: {
                  rootBox: "w-full",
                  card: "shadow-none bg-transparent",
                },
              }}
            />
          </div>
          <p className="mt-4 flex items-start gap-2 text-xs text-on-surface-variant">
            <Icon name="info" className="mt-0.5 text-[16px]" />
            Enable Google under Clerk Dashboard → Configure → SSO connections.
            Admins are emails listed in ADMIN_EMAILS.
          </p>
        </SignedOut>

        <SignedIn>
          <p className="text-center text-sm text-on-surface-variant">
            You&apos;re signed in — redirecting…
          </p>
        </SignedIn>
      </div>

      <Link
        to="/"
        className="mt-8 text-sm font-semibold text-on-surface-variant underline-offset-2 hover:underline"
      >
        Browse the fridge as a guest
      </Link>
    </main>
  );
}
