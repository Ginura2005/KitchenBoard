import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@clerk/clerk-react";
import { useRecipes } from "../context/RecipeContext";
import type { ReactNode } from "react";
import { PageSkeleton } from "./Skeleton";

export function RequireAuth({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();
  const { isLoggedIn, loading } = useRecipes();
  const location = useLocation();

  if (!isLoaded || loading) {
    return <PageSkeleton />;
  }

  if (!isSignedIn || !isLoggedIn) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}
