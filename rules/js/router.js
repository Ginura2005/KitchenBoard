/** Hash-based SPA router for KitchenBoard vanilla port. */

import * as store from "./store.js";
import { renderNav, renderFooter, escapeHtml } from "./components.js";
import * as pages from "./pages.js";

/** Ephemeral UI state that shouldn't live in the store (forms, checkboxes, filters). */
let ui = {
  communityFilter: "All",
  library: { q: "", category: "All", difficulty: "All", maxTime: Infinity },
  recipeChecked: {},
  commit: { form: null, error: "", committed: null },
  leaderboardRanking: "Highest Reputation",
  loginSelectedId: "u-you",
  loginRedirect: "/",
  pendingDeleteId: null,
};

export function getUi() {
  return ui;
}

export function setUi(patch) {
  ui = { ...ui, ...patch };
}

function parseHash() {
  let raw = location.hash || "#/";
  if (!raw.startsWith("#")) raw = "#" + raw;
  const withoutHash = raw.slice(1) || "/";
  const [pathPart, queryPart = ""] = withoutHash.split("?");
  const path = pathPart.startsWith("/") ? pathPart : "/" + pathPart;
  const query = Object.fromEntries(new URLSearchParams(queryPart));
  return { path, query, hash: raw };
}

function navigate(to, { replace = false } = {}) {
  const target = to.startsWith("#") ? to : `#${to.startsWith("/") ? to : "/" + to}`;
  if (replace) {
    location.replace(target);
  } else {
    location.hash = target;
  }
}

function requireAuth(dest) {
  const { isLoggedIn } = store.getState();
  if (isLoggedIn) return true;
  ui.loginRedirect = dest.replace(/^#/, "") || "/";
  navigate("#/login");
  return false;
}

function renderPage() {
  const { path, query } = parseHash();
  const { isLoggedIn } = store.getState();
  const hash = location.hash || "#/";

  // Auth gates
  if (path === "/commit" && !isLoggedIn) {
    ui.loginRedirect = path + (query.fork ? `?fork=${query.fork}` : "");
    navigate("#/login", { replace: true });
    return;
  }
  if (path === "/notifications" && !isLoggedIn) {
    ui.loginRedirect = "/notifications";
    navigate("#/login", { replace: true });
    return;
  }
  if (path === "/login" && isLoggedIn) {
    const dest = ui.loginRedirect || "/";
    navigate("#" + (dest.startsWith("/") ? dest : "/" + dest), { replace: true });
    return;
  }

  let mainHtml = "";
  if (path === "/" || path === "") {
    mainHtml = pages.renderHome();
  } else if (path === "/community") {
    mainHtml = pages.renderCommunity({ filter: ui.communityFilter });
  } else if (path === "/library") {
    mainHtml = pages.renderLibrary(ui.library);
  } else if (path.startsWith("/recipe/")) {
    const id = path.slice("/recipe/".length);
    mainHtml = pages.renderRecipeDetail(id, {
      checked: ui.recipeChecked[id] || [],
    });
  } else if (path === "/commit") {
    mainHtml = pages.renderCommit(
      { fork: query.fork },
      {
        form: ui.commit.form,
        error: ui.commit.error,
        committed: ui.commit.committed,
      },
    );
  } else if (path === "/saved") {
    mainHtml = pages.renderSaved();
  } else if (path === "/leaderboard") {
    mainHtml = pages.renderLeaderboard({ ranking: ui.leaderboardRanking });
  } else if (path === "/notifications") {
    mainHtml = pages.renderNotifications();
  } else if (path === "/profile") {
    mainHtml = pages.renderProfile();
  } else if (path === "/login") {
    mainHtml = pages.renderLogin({ selectedId: ui.loginSelectedId });
  } else {
    mainHtml = pages.renderNotFound();
  }

  const app = document.getElementById("app");
  app.innerHTML = `
    ${renderNav(hash)}
    <div id="page-root" class="flex-grow">${mainHtml}</div>
    ${renderFooter()}
  `;

  // Delete modal if pending
  if (ui.pendingDeleteId) {
    const recipe = store.getRecipe(ui.pendingDeleteId);
    if (recipe) {
      const modal = document.createElement("div");
      modal.id = "delete-modal-overlay";
      modal.className =
        "fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4";
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");
      modal.innerHTML = `
        <div class="w-full max-w-sm rounded-xl bg-paper p-6 shadow-2xl">
          <h2 class="mb-2 font-hand text-2xl font-semibold text-on-surface">Take this note off the fridge?</h2>
          <p class="mb-6 text-sm text-on-surface-variant">"${escapeHtml(recipe.title)}" and all of its versions will be removed. This can't be undone.</p>
          <div class="flex justify-end gap-3">
            <button type="button" data-cancel-delete class="rounded-lg px-4 py-2 text-sm font-semibold text-on-surface-variant hover:bg-surface-container">Keep it</button>
            <button type="button" data-confirm-delete class="rounded-lg bg-error px-4 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-90">Delete recipe</button>
          </div>
        </div>`;
      app.appendChild(modal);
    }
  }

  bindPageListeners(path, query);
  window.scrollTo(0, 0);
}

function renumberSteps() {
  document.querySelectorAll("#steps-list [data-step-row]").forEach((row, i) => {
    const num = row.querySelector(".step-num");
    if (num) num.textContent = String(i + 1);
  });
}

function bindCommitForm() {
  const form = document.getElementById("recipe-form");
  if (!form) return;

  form.querySelectorAll("[data-difficulty]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const d = btn.getAttribute("data-difficulty");
      document.getElementById("difficulty-input").value = d;
      form.querySelectorAll("[data-difficulty]").forEach((b) => {
        const active = b.getAttribute("data-difficulty") === d;
        b.className = `rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${
          active
            ? "bg-primary text-white shadow-sm"
            : "bg-surface-container text-on-surface-variant hover:bg-surface-container-high"
        }`;
      });
    });
  });

  document.getElementById("add-ingredient")?.addEventListener("click", () => {
    const list = document.getElementById("ingredients-list");
    const count = list.querySelectorAll("[data-ingredient-row]").length;
    const row = document.createElement("div");
    row.className = "flex items-center gap-2";
    row.setAttribute("data-ingredient-row", "");
    row.innerHTML = `
      <span class="h-2 w-2 shrink-0 rounded-full bg-accent-green/60"></span>
      <input type="text" name="ingredient" placeholder="Ingredient ${count + 1} — e.g. 2 cups flour"
        class="w-full rounded-lg border border-outline-variant/60 bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none" />
      <button type="button" data-remove-ingredient class="rounded-full p-1.5 text-on-surface-variant transition-colors hover:bg-error/10 hover:text-error">
        <span class="material-symbols-outlined text-[18px]">close</span>
      </button>`;
    list.appendChild(row);
  });

  document.getElementById("add-step")?.addEventListener("click", () => {
    const list = document.getElementById("steps-list");
    const count = list.querySelectorAll("[data-step-row]").length;
    const row = document.createElement("div");
    row.className = "flex gap-3";
    row.setAttribute("data-step-row", "");
    row.innerHTML = `
      <div class="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-outline-variant/50 bg-primary-container font-bold text-primary step-num">${count + 1}</div>
      <div class="w-full space-y-2">
        <input type="text" name="step-title" placeholder="Step title (optional)" class="w-full rounded-lg border border-outline-variant/60 bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none font-semibold" />
        <textarea name="step-text" rows="2" placeholder="Describe this step..." class="w-full rounded-lg border border-outline-variant/60 bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none"></textarea>
      </div>
      <button type="button" data-remove-step class="mt-1 h-8 rounded-full p-1.5 text-on-surface-variant transition-colors hover:bg-error/10 hover:text-error">
        <span class="material-symbols-outlined text-[18px]">close</span>
      </button>`;
    list.appendChild(row);
  });

  form.addEventListener("click", (e) => {
    const remIng = e.target.closest("[data-remove-ingredient]");
    if (remIng) {
      const list = document.getElementById("ingredients-list");
      if (list.querySelectorAll("[data-ingredient-row]").length > 1) {
        remIng.closest("[data-ingredient-row]").remove();
      }
      return;
    }
    const remStep = e.target.closest("[data-remove-step]");
    if (remStep) {
      const list = document.getElementById("steps-list");
      if (list.querySelectorAll("[data-step-row]").length > 1) {
        remStep.closest("[data-step-row]").remove();
        renumberSteps();
      }
    }
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const isFork = form.dataset.isFork === "true";
    const title = form.title.value.trim();
    const ingredients = [...form.querySelectorAll('[name="ingredient"]')]
      .map((el) => el.value.trim())
      .filter(Boolean);
    const steps = [...form.querySelectorAll("[data-step-row]")]
      .map((row) => ({
        title: row.querySelector('[name="step-title"]').value.trim(),
        text: row.querySelector('[name="step-text"]').value.trim(),
      }))
      .filter((s) => s.text);
    const changeNote = form.changeNote?.value.trim() || "";

    let error = "";
    if (!title) error = "Give your recipe a name.";
    else if (ingredients.length === 0) error = "Add at least one ingredient.";
    else if (steps.length === 0) error = "Write at least one instruction step.";
    else if (isFork && !changeNote)
      error = "Tell the community what you changed in your version.";

    if (error) {
      ui.commit = {
        ...ui.commit,
        error,
        form: {
          title: form.title.value,
          description: form.description.value,
          ingredients: [...form.querySelectorAll('[name="ingredient"]')].map(
            (el) => el.value,
          ),
          instructions: [...form.querySelectorAll("[data-step-row]")].map(
            (row) => ({
              title: row.querySelector('[name="step-title"]').value,
              text: row.querySelector('[name="step-text"]').value,
            }),
          ),
          category: form.category.value,
          cuisine: form.cuisine.value,
          cookingTime: Number(form.cookingTime.value),
          difficulty: form.difficulty.value,
          servings: Number(form.servings.value),
          tags: form.tags.value,
          changeNote,
          image: form.dataset.image || undefined,
          parentRecipeId: form.dataset.parentId || undefined,
        },
      };
      renderPage();
      return;
    }

    const draft = {
      title,
      description: form.description.value.trim(),
      ingredients,
      instructions: steps.map((s, i) => ({
        title: s.title || `Step ${i + 1}`,
        text: s.text,
      })),
      category: form.category.value,
      cuisine: form.cuisine.value.trim() || "Home-style",
      cookingTime: Number(form.cookingTime.value),
      difficulty: form.difficulty.value,
      servings: Number(form.servings.value),
      tags: form.tags.value
        .split(",")
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean),
      image: form.dataset.image || undefined,
      parentRecipeId: form.dataset.parentId || undefined,
      changeNote: changeNote || undefined,
    };

    const recipe = store.addRecipe(draft);
    ui.commit = { form: null, error: "", committed: recipe };
    window.scrollTo({ top: 0, behavior: "smooth" });
    renderPage();
  });
}

function bindLibraryFilters() {
  const search = document.getElementById("library-search");
  const category = document.getElementById("library-category");
  const difficulty = document.getElementById("library-difficulty");
  if (!search) return;

  let timer;
  search.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      ui.library = { ...ui.library, q: search.value };
      renderPage();
      const el = document.getElementById("library-search");
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    }, 200);
  });
  category?.addEventListener("change", () => {
    ui.library = { ...ui.library, category: category.value };
    renderPage();
  });
  difficulty?.addEventListener("change", () => {
    ui.library = { ...ui.library, difficulty: difficulty.value };
    renderPage();
  });
}

function bindLoginForm() {
  const form = document.getElementById("login-form");
  if (!form) return;

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const handle = document.getElementById("handle")?.value.trim();
    const selected = document.getElementById("selected-chef")?.value;
    store.login(handle || selected);
    const dest = ui.loginRedirect || "/";
    ui.loginRedirect = "/";
    navigate("#" + (dest.startsWith("/") ? dest : "/" + dest), {
      replace: true,
    });
  });
}

function bindPageListeners(path, query) {
  // Reset commit form when entering commit fresh
  if (path === "/commit" && !ui.commit.committed && !ui.commit.form) {
    // form rendered from parent; keep as-is
  }
  if (path !== "/commit") {
    ui.commit = { form: null, error: "", committed: null };
  }

  bindCommitForm();
  bindLibraryFilters();
  bindLoginForm();

  // When entering commit with a new fork, clear previous form state keyed to parent
  if (path === "/commit" && query.fork && ui.commit.form?.parentRecipeId !== query.fork) {
    // already handled by render using parent
  }
}

/** Global click delegation */
function onDocumentClick(e) {
  const stop = e.target.closest("[data-stop]");
  if (stop && stop.hasAttribute("data-toggle-save")) {
    e.preventDefault();
    e.stopPropagation();
    const id = stop.getAttribute("data-toggle-save");
    if (!store.getState().isLoggedIn) {
      requireAuth(location.hash || "#/");
      return;
    }
    store.toggleSave(id);
    return;
  }

  const requireAuthEl = e.target.closest("[data-require-auth]");
  if (requireAuthEl) {
    const dest =
      requireAuthEl.getAttribute("data-nav") ||
      requireAuthEl.getAttribute("href") ||
      "#/";
    if (!requireAuth(dest)) {
      e.preventDefault();
      return;
    }
  }

  const navEl = e.target.closest("[data-nav]");
  if (navEl && !e.target.closest("[data-toggle-save][data-stop]")) {
    e.preventDefault();
    const dest = navEl.getAttribute("data-nav");
    if (dest && dest.startsWith("#/commit")) {
      ui.commit = { form: null, error: "", committed: null };
    }
    if ((location.hash || "#/") === dest) {
      renderPage();
    } else {
      navigate(dest);
    }
    return;
  }

  const voteBtn = e.target.closest("[data-vote]");
  if (voteBtn) {
    e.preventDefault();
    e.stopPropagation();
    if (!store.getState().isLoggedIn) {
      requireAuth(location.hash || "#/");
      return;
    }
    store.vote(
      voteBtn.getAttribute("data-recipe-id"),
      Number(voteBtn.getAttribute("data-vote")),
    );
    return;
  }

  const saveBtn = e.target.closest("[data-toggle-save]");
  if (saveBtn) {
    e.preventDefault();
    e.stopPropagation();
    if (!store.getState().isLoggedIn) {
      requireAuth(location.hash || "#/");
      return;
    }
    store.toggleSave(saveBtn.getAttribute("data-toggle-save"));
    return;
  }

  const deleteBtn = e.target.closest("[data-delete-recipe]");
  if (deleteBtn) {
    e.preventDefault();
    ui.pendingDeleteId = deleteBtn.getAttribute("data-delete-recipe");
    renderPage();
    return;
  }

  if (e.target.closest("[data-cancel-delete]")) {
    ui.pendingDeleteId = null;
    renderPage();
    return;
  }

  if (e.target.closest("[data-confirm-delete]")) {
    if (ui.pendingDeleteId) store.deleteRecipe(ui.pendingDeleteId);
    ui.pendingDeleteId = null;
    renderPage();
    return;
  }

  const approve = e.target.closest("[data-approve]");
  if (approve) {
    store.approveRecipe(approve.getAttribute("data-approve"));
    return;
  }

  const reject = e.target.closest("[data-reject]");
  if (reject) {
    store.rejectRecipe(reject.getAttribute("data-reject"));
    navigate("#/library");
    return;
  }

  const filter = e.target.closest("[data-community-filter]");
  if (filter) {
    ui.communityFilter = filter.getAttribute("data-community-filter");
    renderPage();
    return;
  }

  const timeBtn = e.target.closest("[data-library-time]");
  if (timeBtn) {
    const max = Number(timeBtn.getAttribute("data-library-time"));
    ui.library = { ...ui.library, maxTime: max };
    renderPage();
    return;
  }

  const rank = e.target.closest("[data-leaderboard-rank]");
  if (rank) {
    ui.leaderboardRanking = rank.getAttribute("data-leaderboard-rank");
    renderPage();
    return;
  }

  const pickChef = e.target.closest("[data-pick-chef]");
  if (pickChef) {
    ui.loginSelectedId = pickChef.getAttribute("data-pick-chef");
    renderPage();
    return;
  }

  if (e.target.closest("[data-mark-all-read]")) {
    store.markAllNotificationsRead();
    return;
  }

  if (e.target.closest("[data-logout]")) {
    store.logout();
    navigate("#/");
    return;
  }

  const checkIng = e.target.closest("[data-check-ing]");
  if (checkIng) {
    const { path } = parseHash();
    const id = path.slice("/recipe/".length);
    const index = Number(checkIng.getAttribute("data-check-ing"));
    const set = new Set(ui.recipeChecked[id] || []);
    if (set.has(index)) set.delete(index);
    else set.add(index);
    ui.recipeChecked = { ...ui.recipeChecked, [id]: [...set] };
    // Update label style without full re-render to keep scroll
    const label = document.querySelector(`label[for="ing-${index}"]`);
    if (label) {
      label.classList.toggle("line-through", set.has(index));
      label.classList.toggle("text-on-surface-variant/50", set.has(index));
    }
  }
}

export function startRouter() {
  document.addEventListener("click", onDocumentClick);
  window.addEventListener("hashchange", () => {
    // Clear commit success when leaving
    const { path } = parseHash();
    if (path !== "/commit") {
      ui.commit = { form: null, error: "", committed: null };
    }
    renderPage();
  });
  store.subscribe(() => renderPage());

  if (!location.hash) {
    location.hash = "#/";
  } else {
    renderPage();
  }
}

export { navigate, requireAuth };
