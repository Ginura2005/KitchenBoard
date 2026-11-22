import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useAuth, useClerk, useUser } from "@clerk/clerk-react";
import type {
  AppNotification,
  Recipe,
  RecipeDraft,
  User,
  VoteDirection,
} from "../types/recipe";
import { mockNotifications, mockRecipes, mockUsers } from "../data/mockData";
import {
  checkHealth,
  createRecipe,
  fetchMe,
  pingLogin,
  fetchNotifications,
  fetchRecipe,
  fetchRecipes,
  fetchSaves,
  fetchUsers,
  fetchVotes,
  markNotificationsRead,
  patchRecipe,
  postVote,
  setAuthTokenGetter,
  toggleSaveApi,
} from "../api/client";
import { useToast } from "../components/Toast";

interface RecipeContextValue {
  recipes: Recipe[];
  users: Record<string, User>;
  currentUser: User | null;
  isLoggedIn: boolean;
  loading: boolean;
  offline: boolean;
  hasMore: boolean;
  loadMore: () => Promise<void>;
  logout: () => void;
  notifications: AppNotification[];
  savedIds: string[];
  votes: Record<string, VoteDirection>;
  getRecipe: (id: string) => Recipe | undefined;
  getBranches: (id: string) => Recipe[];
  ensureRecipe: (id: string) => Promise<Recipe | undefined>;
  addRecipe: (draft: RecipeDraft) => Promise<Recipe | null>;
  deleteRecipe: (id: string) => Promise<void>;
  approveRecipe: (id: string) => Promise<void>;
  rejectRecipe: (id: string) => Promise<void>;
  vote: (recipeId: string, direction: VoteDirection) => Promise<void>;
  toggleSave: (recipeId: string) => Promise<void>;
  isSaved: (recipeId: string) => boolean;
  markAllNotificationsRead: () => Promise<void>;
  unreadCount: number;
  refresh: () => Promise<void>;
}

const RecipeContext = createContext<RecipeContextValue | null>(null);

const mockUsersById: Record<string, User> = Object.fromEntries(
  mockUsers.map((u) => [u.id, u]),
);

const PAGE = 24;

export function RecipeProvider({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const { user: clerkUser } = useUser();
  const { signOut } = useClerk();
  const { pushToast } = useToast();

  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [total, setTotal] = useState(0);
  const [usersById, setUsersById] =
    useState<Record<string, User>>(mockUsersById);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [votes, setVotes] = useState<Record<string, VoteDirection>>({});
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);

  const isLoggedIn = Boolean(isSignedIn && currentUser);
  const hasMore = recipes.filter((r) => r.status === "approved").length < total;

  useEffect(() => {
    if (!isLoaded) return;
    if (isSignedIn) {
      setAuthTokenGetter(() => getToken());
    } else {
      setAuthTokenGetter(null);
      setCurrentUser(null);
      setVotes({});
      setSavedIds([]);
    }
  }, [isLoaded, isSignedIn, getToken]);

  const refresh = async () => {
    try {
      const list = await fetchRecipes({
        status: "approved",
        limit: PAGE,
        skip: 0,
      });
      setOffline(false);
      setRecipes(list.recipes);
      setTotal(list.total);

      try {
        const apiUsers = await fetchUsers();
        setUsersById({
          ...mockUsersById,
          ...Object.fromEntries(apiUsers.map((u) => [u.id, u])),
        });
      } catch {
        setUsersById(mockUsersById);
      }

      if (isSignedIn) {
        const me = await fetchMe();
        setCurrentUser(me);
        setUsersById((prev) => ({ ...prev, [me.id]: me }));

        const loginKey = `kb_login_ping_${me.id}`;
        if (!sessionStorage.getItem(loginKey)) {
          sessionStorage.setItem(loginKey, "1");
          void pingLogin()
            .then((updated) => setCurrentUser(updated))
            .catch(() => undefined);
        }

        const [pending, userVotes, userSaves, userNotes] = await Promise.all([
          fetchRecipes({ status: "pending", limit: 48, skip: 0, auth: true }).catch(
            () => ({ recipes: [] as Recipe[], total: 0, limit: 0, skip: 0 }),
          ),
          fetchVotes(),
          fetchSaves(),
          fetchNotifications(),
        ]);
        setRecipes((prev) => {
          const map = new Map(prev.map((r) => [r.id, r]));
          for (const r of pending.recipes) map.set(r.id, r);
          return [...map.values()];
        });
        setVotes(userVotes);
        setSavedIds(userSaves);
        setNotifications(userNotes);
      } else {
        setCurrentUser(null);
        setVotes({});
        setSavedIds([]);
        setNotifications([]);
      }
    } catch {
      const health = await checkHealth();
      setOffline(!health.ok);
      setRecipes(mockRecipes);
      setTotal(mockRecipes.length);
      setUsersById(mockUsersById);
      setNotifications(mockNotifications);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isLoaded) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      if (!cancelled) await refresh();
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded, isSignedIn, clerkUser?.id]);

  const loadMore = async () => {
    if (!hasMore || offline) return;
    const approvedCount = recipes.filter((r) => r.status === "approved").length;
    const next = await fetchRecipes({
      status: "approved",
      limit: PAGE,
      skip: approvedCount,
    });
    setRecipes((prev) => {
      const map = new Map(prev.map((r) => [r.id, r]));
      for (const r of next.recipes) map.set(r.id, r);
      return [...map.values()];
    });
    setTotal(next.total);
  };

  const logout = () => {
    void signOut({ redirectUrl: "/" });
  };

  const getRecipe = useCallback(
    (id: string) => recipes.find((r) => r.id === id),
    [recipes],
  );

  const ensureRecipe = useCallback(async (id: string) => {
    try {
      const full = await fetchRecipe(id);
      setRecipes((prev) => {
        const map = new Map(prev.map((r) => [r.id, r]));
        map.set(full.id, full);
        return [...map.values()];
      });
      return full;
    } catch {
      return undefined;
    }
  }, []);

  const getBranches = useCallback(
    (id: string) => recipes.filter((r) => r.parentRecipeId === id),
    [recipes],
  );

  const addRecipe = async (draft: RecipeDraft): Promise<Recipe | null> => {
    if (!currentUser) return null;
    if (offline) throw new Error("You're offline — try again when the API is up.");
    const recipe = await createRecipe(draft);
    setRecipes((prev) => {
      const next = draft.parentRecipeId
        ? prev.map((r) =>
            r.id === draft.parentRecipeId
              ? { ...r, forkCount: r.forkCount + 1 }
              : r,
          )
        : prev;
      return [recipe, ...next];
    });
    try {
      const me = await fetchMe();
      setCurrentUser(me);
      setNotifications(await fetchNotifications());
    } catch {
      // ignore
    }
    return recipe;
  };

  const deleteRecipe = async (id: string) => {
    if (!currentUser) return;
    const recipe = getRecipe(id);
    if (!recipe) return;
    if (recipe.authorId !== currentUser.id && currentUser.role !== "admin")
      return;
    await patchRecipe(id, "delete");
    setRecipes((prev) =>
      prev.filter((r) => r.id !== id && r.parentRecipeId !== id),
    );
    pushToast("Recipe removed", "success");
  };

  const approveRecipe = async (id: string) => {
    if (!currentUser || currentUser.role !== "admin") return;
    const updated = await patchRecipe(id, "approve");
    if (updated) {
      setRecipes((prev) => prev.map((r) => (r.id === id ? updated : r)));
      pushToast("Approved — live on the fridge", "success");
    }
  };

  const rejectRecipe = async (id: string) => {
    if (!currentUser || currentUser.role !== "admin") return;
    const updated = await patchRecipe(id, "reject");
    if (updated) {
      setRecipes((prev) => prev.map((r) => (r.id === id ? updated : r)));
      pushToast("Recipe rejected", "info");
    }
  };

  const vote = async (recipeId: string, direction: VoteDirection) => {
    if (!currentUser) return;
    try {
      const result = await postVote(recipeId, direction);
      setVotes(result.votes);
      setRecipes((prev) =>
        prev.map((r) =>
          r.id === recipeId ? { ...r, votes: result.recipeVotes } : r,
        ),
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Vote failed", "error");
    }
  };

  const toggleSave = async (recipeId: string) => {
    if (!currentUser) return;
    try {
      const result = await toggleSaveApi(recipeId);
      setSavedIds(result.savedIds);
      setRecipes((prev) =>
        prev.map((r) =>
          r.id === recipeId ? { ...r, saveCount: result.saveCount } : r,
        ),
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Save failed", "error");
    }
  };

  const isSaved = (recipeId: string) =>
    Boolean(currentUser && savedIds.includes(recipeId));

  const markAllNotificationsRead = async () => {
    if (!currentUser) return;
    await markNotificationsRead();
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const unreadCount = currentUser
    ? notifications.filter((n) => !n.read).length
    : 0;

  const value = useMemo<RecipeContextValue>(
    () => ({
      recipes,
      users: usersById,
      currentUser,
      isLoggedIn,
      loading,
      offline,
      hasMore,
      loadMore,
      logout,
      notifications,
      savedIds,
      votes,
      getRecipe,
      getBranches,
      ensureRecipe,
      addRecipe,
      deleteRecipe,
      approveRecipe,
      rejectRecipe,
      vote,
      toggleSave,
      isSaved,
      markAllNotificationsRead,
      unreadCount,
      refresh,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      recipes,
      usersById,
      currentUser,
      isLoggedIn,
      loading,
      offline,
      hasMore,
      notifications,
      savedIds,
      votes,
      unreadCount,
      total,
    ],
  );

  return (
    <RecipeContext.Provider value={value}>{children}</RecipeContext.Provider>
  );
}

export function useRecipes(): RecipeContextValue {
  const ctx = useContext(RecipeContext);
  if (!ctx) throw new Error("useRecipes must be used inside RecipeProvider");
  return ctx;
}
