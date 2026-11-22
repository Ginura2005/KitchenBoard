import { BrowserRouter, Route, Routes, useLocation } from "react-router-dom";
import { lazy, Suspense, useEffect } from "react";
import { RecipeProvider } from "./context/RecipeContext";
import { NavBar } from "./components/NavBar";
import { Footer } from "./components/Footer";
import { RequireAuth } from "./components/RequireAuth";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { ToastProvider } from "./components/Toast";
import { PageSkeleton, FridgeSkeleton } from "./components/Skeleton";
import { Home } from "./pages/Home";
import { useRecipes } from "./context/RecipeContext";

const Community = lazy(() =>
  import("./pages/Community").then((m) => ({ default: m.Community })),
);
const Library = lazy(() =>
  import("./pages/Library").then((m) => ({ default: m.Library })),
);
const RecipeDetail = lazy(() =>
  import("./pages/RecipeDetail").then((m) => ({ default: m.RecipeDetail })),
);
const CommitRecipe = lazy(() =>
  import("./pages/CommitRecipe").then((m) => ({ default: m.CommitRecipe })),
);
const Saved = lazy(() =>
  import("./pages/Saved").then((m) => ({ default: m.Saved })),
);
const Leaderboard = lazy(() =>
  import("./pages/Leaderboard").then((m) => ({ default: m.Leaderboard })),
);
const Notifications = lazy(() =>
  import("./pages/Notifications").then((m) => ({ default: m.Notifications })),
);
const Profile = lazy(() =>
  import("./pages/Profile").then((m) => ({ default: m.Profile })),
);
const AdminNewsletter = lazy(() =>
  import("./pages/AdminNewsletter").then((m) => ({
    default: m.AdminNewsletter,
  })),
);
const Login = lazy(() =>
  import("./pages/Login").then((m) => ({ default: m.Login })),
);
const NotFound = lazy(() =>
  import("./pages/NotFound").then((m) => ({ default: m.NotFound })),
);

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function OfflineBanner() {
  const { offline, refresh } = useRecipes();
  if (!offline) return null;
  return (
    <div className="bg-amber-100 px-4 py-2 text-center text-sm font-semibold text-amber-900">
      Offline mode — showing cached fridge.{" "}
      <button
        type="button"
        className="underline"
        onClick={() => void refresh()}
      >
        Retry connection
      </button>
    </div>
  );
}

function AppShell() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <div className="kitchen-bg flex min-h-screen flex-col">
        <NavBar />
        <OfflineBanner />
        <div className="flex-grow">
          <ErrorBoundary>
            <Suspense fallback={<PageSkeleton />}>
              <Routes>
                <Route path="/" element={<HomeWithSkeleton />} />
                <Route path="/community" element={<Community />} />
                <Route path="/library" element={<Library />} />
                <Route path="/recipe/:id" element={<RecipeDetail />} />
                <Route path="/login" element={<Login />} />
                <Route
                  path="/commit"
                  element={
                    <RequireAuth>
                      <CommitRecipe />
                    </RequireAuth>
                  }
                />
                <Route path="/saved" element={<Saved />} />
                <Route path="/leaderboard" element={<Leaderboard />} />
                <Route
                  path="/notifications"
                  element={
                    <RequireAuth>
                      <Notifications />
                    </RequireAuth>
                  }
                />
                <Route path="/profile" element={<Profile />} />
                <Route
                  path="/admin/newsletter"
                  element={
                    <RequireAuth>
                      <AdminNewsletter />
                    </RequireAuth>
                  }
                />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </ErrorBoundary>
        </div>
        <Footer />
      </div>
    </BrowserRouter>
  );
}

function HomeWithSkeleton() {
  const { loading } = useRecipes();
  if (loading) {
    return (
      <main className="mx-auto w-full max-w-7xl px-4 py-10 md:px-12">
        <FridgeSkeleton />
      </main>
    );
  }
  return <Home />;
}

function App() {
  return (
    <ToastProvider>
      <RecipeProvider>
        <AppShell />
      </RecipeProvider>
    </ToastProvider>
  );
}

export default App;
