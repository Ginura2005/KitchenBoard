/** Port of RecipeContext v5 — localStorage-backed recipe/auth state. */

import {
  mockNotifications,
  mockRecipes,
  mockUsers,
} from "./data.js";

const STATE_KEY = "kitchenboard-state-v5";
const AUTH_KEY = "kitchenboard-auth-v1";
const LEGACY_STATE_KEY = "kitchenboard-state-v3";

const DEFAULT_SAVES = [
  "r-salmon",
  "r-kottu",
  "r-pancakes",
  "r-kiribath",
  "r-sourdough",
];

export const usersById = Object.fromEntries(mockUsers.map((u) => [u.id, u]));

const listeners = new Set();

function isRecipe(value) {
  if (!value || typeof value !== "object") return false;
  return (
    typeof value.id === "string" &&
    typeof value.title === "string" &&
    typeof value.authorId === "string" &&
    typeof value.votes === "number" &&
    Array.isArray(value.ingredients) &&
    Array.isArray(value.instructions)
  );
}

function isNotification(value) {
  if (!value || typeof value !== "object") return false;
  return typeof value.id === "string" && typeof value.message === "string";
}

function isVoteMap(value) {
  if (!value || typeof value !== "object") return false;
  return Object.values(value).every((v) => v === 1 || v === -1);
}

function loadAuthUserId() {
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const id = parsed.authUserId;
    if (id === null) return null;
    if (typeof id === "string" && usersById[id]) return id;
    return null;
  } catch {
    return null;
  }
}

function loadPersisted() {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (raw) {
      const data = JSON.parse(raw);
      if (!data || typeof data !== "object") return null;
      if (data.version !== 5) return null;
      if (!Array.isArray(data.recipes) || !data.recipes.every(isRecipe)) return null;
      if (!data.savedByUser || typeof data.savedByUser !== "object") return null;
      if (!data.votesByUser || typeof data.votesByUser !== "object") return null;
      if (
        !Array.isArray(data.notifications) ||
        !data.notifications.every(isNotification)
      )
        return null;
      return data;
    }

    const legacyRaw = localStorage.getItem(LEGACY_STATE_KEY);
    if (!legacyRaw) return null;
    const data = JSON.parse(legacyRaw);
    if (!data || typeof data !== "object") return null;
    if (data.version !== 3) return null;
    if (!Array.isArray(data.recipes) || !data.recipes.every(isRecipe)) return null;
    if (
      !Array.isArray(data.savedIds) ||
      !data.savedIds.every((id) => typeof id === "string")
    )
      return null;
    if (!data.votes || typeof data.votes !== "object") return null;
    if (
      !Array.isArray(data.notifications) ||
      !data.notifications.every(isNotification)
    )
      return null;

    return {
      version: 5,
      recipes: mockRecipes,
      savedByUser: { "u-you": data.savedIds },
      votesByUser: {
        "u-you": isVoteMap(data.votes) ? data.votes : {},
      },
      notifications: data.notifications,
    };
  } catch {
    return null;
  }
}

/** Resolve a mock user by id, handle, or name. Unknown → Alex (u-you). */
export function resolveMockUser(identifier) {
  const raw = identifier.trim();
  if (!raw) return usersById["u-you"];

  const byId = usersById[raw];
  if (byId) return byId;

  const normalized = raw.toLowerCase().replace(/^@/, "");
  const byHandle = mockUsers.find(
    (u) => u.handle.toLowerCase().replace(/^@/, "") === normalized,
  );
  if (byHandle) return byHandle;

  const byName = mockUsers.find(
    (u) => u.name.toLowerCase() === raw.toLowerCase(),
  );
  if (byName) return byName;

  return usersById["u-you"];
}

const persisted = loadPersisted();

const state = {
  authUserId: loadAuthUserId(),
  recipes: persisted?.recipes ?? mockRecipes,
  savedByUser: persisted?.savedByUser ?? { "u-you": DEFAULT_SAVES },
  votesByUser: persisted?.votesByUser ?? {},
  notifications: persisted?.notifications ?? mockNotifications,
};

function persist() {
  try {
    localStorage.setItem(
      STATE_KEY,
      JSON.stringify({
        version: 5,
        recipes: state.recipes,
        savedByUser: state.savedByUser,
        votesByUser: state.votesByUser,
        notifications: state.notifications,
      }),
    );
  } catch {
    /* best-effort */
  }
}

function persistAuth() {
  try {
    localStorage.setItem(
      AUTH_KEY,
      JSON.stringify({ authUserId: state.authUserId }),
    );
  } catch {
    /* best-effort */
  }
}

function notify() {
  persist();
  for (const fn of listeners) fn();
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getState() {
  const currentUser = state.authUserId
    ? (usersById[state.authUserId] ?? null)
    : null;
  const isLoggedIn = currentUser !== null;
  const savedIds = currentUser
    ? (state.savedByUser[currentUser.id] ?? [])
    : [];
  const votes = currentUser
    ? (state.votesByUser[currentUser.id] ?? {})
    : {};
  const unreadCount = currentUser
    ? state.notifications.filter((n) => !n.read).length
    : 0;

  return {
    recipes: state.recipes,
    users: usersById,
    currentUser,
    isLoggedIn,
    notifications: state.notifications,
    savedIds,
    votes,
    unreadCount,
  };
}

export function login(identifier) {
  const user = resolveMockUser(identifier);
  state.authUserId = user.id;
  if (state.savedByUser[user.id] === undefined) {
    state.savedByUser = { ...state.savedByUser, [user.id]: [] };
  }
  if (state.votesByUser[user.id] === undefined) {
    state.votesByUser = { ...state.votesByUser, [user.id]: {} };
  }
  persistAuth();
  notify();
  return user;
}

export function logout() {
  state.authUserId = null;
  persistAuth();
  notify();
}

export function getRecipe(id) {
  return state.recipes.find((r) => r.id === id);
}

export function getBranches(id) {
  return state.recipes.filter((r) => r.parentRecipeId === id);
}

export function voteScore(recipe) {
  return recipe.votes;
}

function pushNotification(n) {
  state.notifications = [
    { ...n, id: `n-${Date.now()}`, time: "just now", read: false },
    ...state.notifications,
  ];
}

export function addRecipe(draft) {
  const { currentUser } = getState();
  if (!currentUser) return null;
  const nowIso = new Date().toISOString();
  const recipe = {
    id: `r-${Date.now()}`,
    title: draft.title,
    description: draft.description,
    authorId: currentUser.id,
    createdAt: nowIso,
    updatedAt: nowIso,
    cookingTime: draft.cookingTime,
    difficulty: draft.difficulty,
    servings: draft.servings,
    ingredients: draft.ingredients,
    instructions: draft.instructions,
    category: draft.category,
    cuisine: draft.cuisine,
    tags: draft.tags,
    image: draft.image,
    votes: 0,
    forkCount: 0,
    saveCount: 0,
    status: "pending",
    version: 1,
    parentRecipeId: draft.parentRecipeId,
    changeNote: draft.changeNote,
  };

  let next = state.recipes;
  if (draft.parentRecipeId) {
    next = next.map((r) =>
      r.id === draft.parentRecipeId
        ? { ...r, forkCount: r.forkCount + 1 }
        : r,
    );
  }
  state.recipes = [recipe, ...next];
  pushNotification({
    type: "pending",
    message: `Your ${draft.parentRecipeId ? "version" : "recipe"} "${draft.title}" was sent and is waiting for approval.`,
    recipeId: recipe.id,
  });
  notify();
  return recipe;
}

export function deleteRecipe(id) {
  const { currentUser } = getState();
  if (!currentUser) return;
  const recipe = getRecipe(id);
  if (!recipe) return;
  if (recipe.authorId !== currentUser.id && currentUser.role !== "admin") return;

  state.recipes = state.recipes.filter(
    (r) => r.id !== id && r.parentRecipeId !== id,
  );
  const nextSaved = {};
  for (const [uid, ids] of Object.entries(state.savedByUser)) {
    nextSaved[uid] = ids.filter((sid) => sid !== id);
  }
  state.savedByUser = nextSaved;

  const nextVotes = {};
  for (const [uid, map] of Object.entries(state.votesByUser)) {
    const copy = { ...map };
    delete copy[id];
    nextVotes[uid] = copy;
  }
  state.votesByUser = nextVotes;
  notify();
}

export function approveRecipe(id) {
  const { currentUser } = getState();
  if (!currentUser || currentUser.role !== "admin") return;
  const recipe = getRecipe(id);
  state.recipes = state.recipes.map((r) =>
    r.id === id
      ? {
          ...r,
          status: "approved",
          badge: "recently-approved",
          updatedAt: new Date().toISOString(),
        }
      : r,
  );
  if (recipe) {
    pushNotification({
      type: "approved",
      message: `"${recipe.title}" was approved and is now live on the fridge! (+50 rep for ${usersById[recipe.authorId]?.handle ?? "the author"})`,
      recipeId: id,
    });
  }
  notify();
}

export function rejectRecipe(id) {
  const { currentUser } = getState();
  if (!currentUser || currentUser.role !== "admin") return;
  const recipe = getRecipe(id);
  state.recipes = state.recipes.map((r) =>
    r.id === id ? { ...r, status: "rejected" } : r,
  );
  if (recipe) {
    pushNotification({
      type: "comment",
      message: `"${recipe.title}" was rejected with feedback requested.`,
      recipeId: id,
    });
  }
  notify();
}

export function vote(recipeId, direction) {
  const { currentUser } = getState();
  if (!currentUser) return;
  const uid = currentUser.id;
  const userVotes = { ...(state.votesByUser[uid] ?? {}) };
  const current = userVotes[recipeId];
  let delta = 0;

  if (current === direction) {
    delta = -current;
    delete userVotes[recipeId];
  } else if (current) {
    delta = direction - current;
    userVotes[recipeId] = direction;
  } else {
    delta = direction;
    userVotes[recipeId] = direction;
  }

  state.votesByUser = { ...state.votesByUser, [uid]: userVotes };
  state.recipes = state.recipes.map((r) =>
    r.id === recipeId ? { ...r, votes: r.votes + delta } : r,
  );
  notify();
}

export function toggleSave(recipeId) {
  const { currentUser } = getState();
  if (!currentUser) return;
  const uid = currentUser.id;
  const userSaves = state.savedByUser[uid] ?? [];
  const currentlySaved = userSaves.includes(recipeId);

  state.recipes = state.recipes.map((r) =>
    r.id === recipeId
      ? {
          ...r,
          saveCount: currentlySaved
            ? Math.max(0, r.saveCount - 1)
            : r.saveCount + 1,
        }
      : r,
  );
  state.savedByUser = {
    ...state.savedByUser,
    [uid]: currentlySaved
      ? userSaves.filter((id) => id !== recipeId)
      : [...userSaves, recipeId],
  };
  notify();
}

export function isSaved(recipeId) {
  const { currentUser, savedIds } = getState();
  return Boolean(currentUser && savedIds.includes(recipeId));
}

export function markAllNotificationsRead() {
  const { currentUser } = getState();
  if (!currentUser) return;
  state.notifications = state.notifications.map((n) => ({ ...n, read: true }));
  notify();
}
