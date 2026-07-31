/** Page renderers — port of src/pages/* */

import {
  CATEGORIES,
  IMAGES,
  KITCHEN_TIP,
  SHOPPING_LIST,
  mockUsers,
} from "./data.js";
import { searchRecipes } from "./search.js";
import { noteDecor } from "./noteStyle.js";
import * as store from "./store.js";
import {
  LOGO,
  avatarHtml,
  escapeHtml,
  icon,
  recipeCardHtml,
  recipeImageHtml,
  stickyNoteHtml,
  voteControlsHtml,
} from "./components.js";

/* ---------- Home ---------- */
export function renderHome() {
  const { recipes, savedIds } = store.getState();
  const approved = recipes.filter((r) => r.status === "approved" && !r.parentRecipeId);
  const todaysPicks = [...approved].sort((a, b) => b.votes - a.votes).slice(0, 6);
  const trending = [...approved]
    .sort((a, b) => b.forkCount * 3 + b.saveCount - (a.forkCount * 3 + a.saveCount))
    .slice(0, 5);
  const recentlyApproved = [...recipes]
    .filter((r) => r.status === "approved")
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
    .slice(0, 5);
  const savedNotes = recipes.filter((r) => savedIds.includes(r.id)).slice(0, 3);

  return `
    <main class="fridge-texture mx-auto w-full max-w-7xl px-4 py-10 md:px-12">
      <div class="relative grid grid-cols-1 gap-8 lg:grid-cols-12">
        <aside class="hidden space-y-12 lg:col-span-3 lg:block">
          <div class="relative mx-auto w-full max-w-[200px] rotate-[-3deg] transform transition-transform hover:rotate-0">
            <div class="magnet mag-blue"></div>
            <div class="rounded-sm border border-surface-variant bg-white p-3 shadow-lg">
              <img src="${IMAGES.familyPhoto}" alt="Family cooking together" class="h-auto w-full border border-surface-variant object-cover sepia-[0.1]" />
              <p class="mt-2 text-center font-hand text-sm text-on-surface-variant">Sunday Brunch!</p>
            </div>
          </div>
          <div class="relative mx-auto w-full max-w-[220px] rotate-[4deg] border-l-4 border-l-red-300 bg-[#fffdf0] p-4 font-hand shadow-md">
            <div class="tape"></div>
            <h3 class="mb-2 font-bold text-primary">Tip of the Day</h3>
            <p class="text-sm text-on-surface-variant">${escapeHtml(KITCHEN_TIP)}</p>
          </div>
          <div class="pastel-yellow relative mx-auto w-full max-w-[220px] rotate-[-2deg] rounded-sm p-4 shadow-md">
            <div class="magnet mag-yellow"></div>
            <h3 class="mt-1 mb-2 font-hand font-bold text-on-surface">Shopping List</h3>
            <ul class="space-y-1.5 font-hand text-sm text-on-surface-variant">
              ${SHOPPING_LIST.map((item) => `
                <li class="flex items-center gap-2">
                  <span class="inline-block h-3 w-3 rounded-sm border border-on-surface-variant/50"></span>
                  ${escapeHtml(item)}
                </li>`).join("")}
            </ul>
          </div>
          ${
            savedNotes.length > 0
              ? `<div class="pastel-blue relative mx-auto w-full max-w-[220px] rotate-[2deg] rounded-sm p-4 shadow-md">
                  <div class="magnet mag-red"></div>
                  <h3 class="mt-1 mb-2 font-hand font-bold text-on-surface">From your cookbook</h3>
                  <ul class="space-y-1.5 text-sm">
                    ${savedNotes.map((r) => `
                      <li><a href="#/recipe/${r.id}" class="font-hand text-on-surface-variant underline-offset-2 hover:text-primary hover:underline">${escapeHtml(r.title)}</a></li>`).join("")}
                  </ul>
                  <a href="#/saved" class="mt-2 inline-block text-xs font-semibold text-primary hover:underline">Open the shelf →</a>
                </div>`
              : ""
          }
        </aside>

        <div class="space-y-16 lg:col-span-9">
          <section>
            <p class="mb-1 font-hand text-lg text-on-surface-variant">Good morning, the fridge is full of ideas.</p>
            <h1 class="relative inline-block text-4xl font-bold text-on-surface md:text-5xl">
              Today's Picks
              <span class="absolute -bottom-2 left-0 h-1 w-full bg-gradient-to-r from-primary to-transparent opacity-30"></span>
            </h1>
          </section>
          <section class="masonry !mt-8">
            ${todaysPicks.map((r) => `<div class="masonry-item">${stickyNoteHtml(r)}</div>`).join("")}
          </section>
          <section>
            <h2 class="mb-6 flex w-max items-center gap-2 border-b-2 border-surface-variant pb-2 text-2xl font-semibold text-on-surface">
              ${icon("local_fire_department", { className: "text-orange-500" })} Trending in the Kitchen
            </h2>
            <div class="no-scrollbar flex snap-x gap-6 overflow-x-auto pb-8">
              ${trending.map((r) => `
                <div class="min-w-[240px] shrink-0 snap-start">
                  ${stickyNoteHtml(r, {
                    footer: `<span class="rounded-full bg-orange-100 px-2 py-1 text-xs font-bold text-orange-800">${r.forkCount} versions · ${r.saveCount} saves</span>`,
                  })}
                </div>`).join("")}
            </div>
          </section>
          <section>
            <h2 class="mb-6 flex w-max items-center gap-2 border-b-2 border-surface-variant pb-2 text-2xl font-semibold text-on-surface">
              ${icon("verified", { className: "text-accent-green" })} Recently Approved
            </h2>
            <div class="no-scrollbar flex snap-x gap-6 overflow-x-auto pb-8">
              ${recentlyApproved.map((r) => `
                <div class="min-w-[240px] shrink-0 snap-start">
                  ${stickyNoteHtml(r, {
                    footer: `<span class="rounded-full bg-green-100 px-2 py-1 text-xs font-bold text-green-800">Approved · v${r.version}</span>`,
                  })}
                </div>`).join("")}
            </div>
          </section>
        </div>
      </div>
    </main>`;
}

/* ---------- Community ---------- */
export function renderCommunity(params = {}) {
  const filter = params.filter || "All";
  const FILTERS = ["All", "Trending Today", ...CATEGORIES];
  const { recipes } = store.getState();
  const visible = recipes.filter((r) => r.status === "approved");
  let feed;
  if (filter === "Trending Today") {
    feed = [...visible].sort((a, b) => b.votes + b.forkCount * 50 - (a.votes + a.forkCount * 50));
  } else if (filter !== "All") {
    feed = visible.filter((r) => r.category === filter);
  } else {
    feed = [...visible].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  }

  return `
    <main class="mx-auto w-full max-w-7xl px-4 py-10 md:px-12">
      <header class="mb-10 text-center md:text-left">
        <h1 class="mb-2 text-4xl font-bold text-on-surface md:text-5xl">Community Kitchen</h1>
        <p class="text-lg text-on-surface-variant">See what's cooking right now. Vote, remix, and pin your favorites.</p>
        <div class="mt-6 flex flex-wrap justify-center gap-2 md:justify-start">
          ${FILTERS.map((f) => `
            <button type="button" data-community-filter="${escapeHtml(f)}"
              class="rounded-full border border-outline-variant/30 px-4 py-1.5 text-sm font-semibold transition-colors ${
                filter === f
                  ? "bg-primary text-white shadow-sm"
                  : "bg-surface-container text-on-surface-variant hover:bg-surface-container-highest"
              }">${escapeHtml(f)}</button>`).join("")}
        </div>
      </header>
      ${
        feed.length === 0
          ? `<p class="py-20 text-center font-hand text-2xl text-on-surface-variant">Nothing simmering in this category yet — be the first to add one!</p>`
          : `<div class="masonry">${feed.map((r) => `<div class="masonry-item">${recipeCardHtml(r)}</div>`).join("")}</div>`
      }
    </main>`;
}

/* ---------- Library ---------- */
export function renderLibrary(params = {}) {
  const { recipes, users, currentUser } = store.getState();
  const query = params.q || "";
  const category = params.category || "All";
  const difficulty = params.difficulty || "All";
  const maxTime = params.maxTime != null ? Number(params.maxTime) : Infinity;

  const TIME_FILTERS = [
    { label: "Any time", max: Infinity },
    { label: "Under 15m", max: 15 },
    { label: "Under 30m", max: 30 },
    { label: "Under 60m", max: 60 },
  ];

  let pool = recipes.filter(
    (r) =>
      r.status === "approved" ||
      (currentUser && (r.authorId === currentUser.id || currentUser.role === "admin")),
  );
  pool = searchRecipes(pool, users, query);
  if (category !== "All") pool = pool.filter((r) => r.category === category);
  if (difficulty !== "All") pool = pool.filter((r) => r.difficulty === difficulty);
  pool = pool.filter((r) => r.cookingTime <= maxTime);

  return `
    <main class="mx-auto w-full max-w-7xl px-4 py-10 md:px-12">
      <header class="mb-8">
        <h1 class="mb-2 text-4xl font-bold text-on-surface md:text-5xl">Recipe Library</h1>
        <p class="text-lg text-on-surface-variant">Every recipe on the fridge. Search by name, ingredient, cuisine, or chef.</p>
      </header>
      <div class="mb-6 relative w-full">
        ${icon("search", { className: "pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-on-surface-variant" })}
        <input type="search" id="library-search" value="${escapeHtml(query)}"
          placeholder="Search recipes, ingredients, cuisines, chefs..."
          class="w-full rounded-full border border-outline-variant/60 bg-white py-3 pr-4 pl-12 text-on-surface shadow-sm transition-shadow placeholder:text-on-surface-variant/60 focus:border-primary focus:shadow-md focus:outline-none" />
      </div>
      <div class="mb-10 flex flex-wrap items-center gap-3">
        <span class="flex items-center gap-1 text-sm font-semibold text-on-surface-variant">
          ${icon("tune", { className: "text-[18px]" })} Filters:
        </span>
        <select id="library-category" aria-label="Filter by category" class="rounded-full border border-outline-variant/60 bg-white px-3 py-1.5 text-sm focus:outline-none">
          <option ${category === "All" ? "selected" : ""}>All</option>
          ${CATEGORIES.map((c) => `<option ${category === c ? "selected" : ""}>${c}</option>`).join("")}
        </select>
        <select id="library-difficulty" aria-label="Filter by difficulty" class="rounded-full border border-outline-variant/60 bg-white px-3 py-1.5 text-sm focus:outline-none">
          <option ${difficulty === "All" ? "selected" : ""}>All</option>
          ${["Easy", "Medium", "Hard"].map((d) => `<option ${difficulty === d ? "selected" : ""}>${d}</option>`).join("")}
        </select>
        <div class="flex gap-1">
          ${TIME_FILTERS.map((t) => `
            <button type="button" data-library-time="${t.max}"
              class="rounded-full px-3 py-1.5 text-sm font-semibold transition-colors ${
                maxTime === t.max
                  ? "bg-primary text-white"
                  : "bg-surface-container text-on-surface-variant hover:bg-surface-container-highest"
              }">${t.label}</button>`).join("")}
        </div>
        <span class="ml-auto text-sm text-on-surface-variant">${pool.length} recipe${pool.length === 1 ? "" : "s"}</span>
      </div>
      ${
        pool.length === 0
          ? `<div class="py-20 text-center">
              ${icon("search_off", { className: "text-6xl text-on-surface-variant/40" })}
              <p class="mt-4 font-hand text-2xl text-on-surface-variant">No recipes match — try loosening the filters.</p>
            </div>`
          : `<div class="masonry">${pool
              .map((r) => {
                const canDelete =
                  currentUser &&
                  (r.authorId === currentUser.id || currentUser.role === "admin");
                return `<div class="masonry-item">${recipeCardHtml(r, { showDelete: canDelete })}</div>`;
              })
              .join("")}</div>`
      }
      <div id="delete-modal" class="hidden fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true"></div>
    </main>`;
}

/* ---------- Recipe Detail ---------- */
export function renderRecipeDetail(id, uiState = {}) {
  const recipe = store.getRecipe(id);
  const { users, currentUser, isLoggedIn } = store.getState();
  const checked = new Set(uiState.checked || []);

  if (!recipe) {
    return `
      <main class="mx-auto max-w-3xl px-4 py-24 text-center">
        ${icon("no_meals", { className: "text-6xl text-on-surface-variant/40" })}
        <h1 class="mt-4 font-hand text-3xl text-on-surface">This note fell off the fridge.</h1>
        <a href="#/library" class="mt-4 inline-block font-semibold text-primary hover:underline">Back to the library →</a>
      </main>`;
  }

  const author = users[recipe.authorId];
  const isAdmin = currentUser?.role === "admin";
  const branches = store.getBranches(recipe.id).filter(
    (b) => b.status === "approved" || isAdmin,
  );
  const parent = recipe.parentRecipeId
    ? store.getRecipe(recipe.parentRecipeId)
    : undefined;
  const saved = store.isSaved(recipe.id);

  return `
    <main class="mx-auto flex w-full max-w-7xl flex-col gap-12 px-4 py-10 md:px-12">
      ${
        recipe.status === "pending"
          ? `<div class="flex flex-col items-start gap-3 rounded-xl border border-amber-300/70 bg-amber-50 p-4 sm:flex-row sm:items-center">
              ${icon("pending_actions", { className: "text-3xl text-amber-600" })}
              <div class="flex-grow">
                <p class="font-semibold text-amber-900">This ${recipe.parentRecipeId ? "version" : "recipe"} is waiting for approval.</p>
                <p class="text-sm text-amber-800">It's invisible to the community until an admin approves it.</p>
              </div>
              ${
                isAdmin
                  ? `<div class="flex gap-2">
                      <button type="button" data-approve="${recipe.id}" class="rounded-lg bg-accent-green px-4 py-2 text-sm font-bold text-white shadow-sm transition-transform hover:-translate-y-0.5">Approve</button>
                      <button type="button" data-reject="${recipe.id}" class="rounded-lg border border-error/40 px-4 py-2 text-sm font-bold text-error transition-colors hover:bg-error/10">Reject</button>
                    </div>`
                  : ""
              }
            </div>`
          : ""
      }
      ${
        parent
          ? `<div class="flex items-center gap-2 rounded-lg bg-surface-container px-4 py-3 text-sm text-on-surface-variant">
              ${icon("account_tree", { className: "text-primary" })}
              <span>Inspired by <a href="#/recipe/${parent.id}" class="font-semibold text-primary hover:underline">${escapeHtml(parent.title)}</a></span>
              ${
                recipe.changeNote
                  ? `<span class="ml-2 hidden rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800 md:inline">What changed: ${escapeHtml(recipe.changeNote)}</span>`
                  : ""
              }
            </div>`
          : ""
      }
      <section class="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        <div class="sticky-note relative rounded-xl bg-surface-container p-3 lg:col-span-7">
          <div class="absolute -top-3 left-1/2 z-10 h-4 w-12 -translate-x-1/2 rotate-2 rounded-sm bg-yellow-200/60 shadow-sm"></div>
          <div class="group relative aspect-[4/3] w-full overflow-hidden rounded-lg">
            ${recipeImageHtml(recipe.image, recipe.title, "h-full w-full object-cover transition-transform duration-700 group-hover:scale-105")}
            <div class="absolute right-0 bottom-0 left-0 flex h-24 items-end justify-between bg-gradient-to-t from-black/50 to-transparent p-4">
              <div class="flex items-center gap-3">
                ${author?.avatar
                  ? `<img src="${escapeHtml(author.avatar)}" alt="${escapeHtml(author.name)}" class="h-10 w-10 rounded-full border-2 border-white/50 object-cover" />`
                  : `<div class="flex h-10 w-10 items-center justify-center rounded-full border-2 border-white/50 bg-primary font-hand text-white">${escapeHtml(author?.name?.[0] ?? "?")}</div>`}
                <div>
                  <p class="text-xs font-semibold text-white drop-shadow-md">Crafted by</p>
                  <p class="text-lg font-semibold text-white drop-shadow-md">
                    ${escapeHtml(author?.name ?? "Unknown chef")}
                    <span class="ml-2 text-xs font-normal opacity-90">${author ? `${author.reputation.toLocaleString()} rep` : ""}</span>
                  </p>
                </div>
              </div>
              ${voteControlsHtml(recipe)}
            </div>
          </div>
        </div>
        <div class="notebook-lines relative flex h-full min-h-[400px] flex-col rounded-lg border border-outline-variant/30 bg-paper p-6 shadow-lg md:p-8 lg:col-span-5">
          <div class="absolute -top-2 right-8 flex h-8 w-8 items-center justify-center rounded-full border border-blue-500 bg-blue-400 shadow-md">
            ${icon("star", { fill: true, className: "text-sm text-white" })}
          </div>
          <div class="mt-2 mb-8">
            <h1 class="mb-2 font-hand text-4xl leading-tight font-semibold text-on-surface md:text-5xl">${escapeHtml(recipe.title)}</h1>
            <p class="text-on-surface-variant">${escapeHtml(recipe.description)}</p>
            <div class="mt-3 flex flex-wrap gap-1.5">
              ${recipe.tags.map((tag) => `<span class="rounded-full bg-surface-container px-2.5 py-0.5 text-xs font-semibold text-on-surface-variant">#${escapeHtml(tag)}</span>`).join("")}
            </div>
          </div>
          <div class="mb-8 grid flex-grow grid-cols-2 gap-6">
            ${[
              { icon: "timer", label: "Cooking Time", value: `${recipe.cookingTime} min` },
              { icon: "bar_chart", label: "Difficulty", value: recipe.difficulty },
              { icon: "group", label: "Servings", value: String(recipe.servings) },
              { icon: "public", label: "Cuisine", value: recipe.cuisine },
            ]
              .map(
                (item) => `
              <div class="flex flex-col gap-1">
                <span class="flex items-center gap-2 text-xs font-bold tracking-wide text-on-surface-variant uppercase">
                  ${icon(item.icon, { className: "text-lg" })} ${item.label}
                </span>
                <span class="text-xl font-semibold text-on-surface">${escapeHtml(item.value)}</span>
              </div>`,
              )
              .join("")}
          </div>
          <div class="mt-auto flex items-center gap-4 border-t border-outline-variant/30 pt-4 text-sm text-on-surface-variant">
            <span class="flex items-center gap-1">${icon("fork_right", { className: "text-[18px]" })} ${recipe.forkCount} versions</span>
            <span class="flex items-center gap-1">${icon("bookmark", { className: "text-[18px]" })} ${recipe.saveCount} saves</span>
            <span class="ml-auto rounded-full bg-surface-container px-3 py-1 text-xs font-bold">v${recipe.version}</span>
          </div>
          <div class="mt-4 flex gap-3">
            <button type="button" data-require-auth data-nav="#/commit?fork=${recipe.id}"
              class="flex flex-grow transform items-center justify-center gap-2 rounded-lg bg-accent-green py-3 text-sm font-bold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:shadow active:scale-95">
              ${icon("fork_right", { fill: true })} Make it my way
            </button>
            <button type="button" aria-label="${saved ? "Unsave" : "Save"}" data-toggle-save="${recipe.id}"
              class="rounded-lg border border-outline-variant/50 p-3 transition-colors active:scale-95 ${
                saved
                  ? "bg-accent-green/15 text-accent-green-dark"
                  : "bg-surface-container-high text-on-surface-variant hover:bg-surface-variant"
              }">
              ${icon(saved ? "bookmark_added" : "bookmark", { fill: saved })}
            </button>
          </div>
        </div>
      </section>
      <section class="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        <div class="rounded-xl border border-outline-variant/40 bg-white p-6 shadow-sm lg:col-span-4">
          <h3 class="mb-6 border-b border-outline-variant/30 pb-2 font-hand text-xl font-semibold text-primary">What you'll need</h3>
          <ul class="space-y-4 text-lg text-on-surface">
            ${recipe.ingredients
              .map(
                (ingredient, index) => `
              <li class="flex items-center gap-3">
                <input id="ing-${index}" type="checkbox" data-check-ing="${index}" ${checked.has(index) ? "checked" : ""}
                  class="h-5 w-5 cursor-pointer rounded accent-[#4caf50]" />
                <label for="ing-${index}" class="cursor-pointer transition-colors ${checked.has(index) ? "text-on-surface-variant/50 line-through" : ""}">${escapeHtml(ingredient)}</label>
              </li>`,
              )
              .join("")}
          </ul>
        </div>
        <div class="relative rounded-xl border border-outline-variant/40 bg-white p-6 shadow-sm md:p-8 lg:col-span-8">
          <h3 class="mb-6 border-b border-outline-variant/30 pb-2 font-hand text-xl font-semibold text-primary">The Process</h3>
          <div class="space-y-8 text-on-surface">
            ${recipe.instructions
              .map(
                (step, index) => `
              <div class="flex gap-4">
                <div class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-outline-variant/50 bg-primary-container font-bold text-primary">${index + 1}</div>
                <div>
                  <p class="mb-1 text-lg font-semibold">${escapeHtml(step.title)}</p>
                  <p class="leading-relaxed text-on-surface-variant">${escapeHtml(step.text)}</p>
                </div>
              </div>`,
              )
              .join("")}
          </div>
        </div>
      </section>
      ${
        branches.length > 0
          ? `<section class="mt-4 border-t border-outline-variant/30 pt-8">
              <div class="mb-6 flex items-center gap-3">
                ${icon("account_tree", { className: "text-2xl text-primary" })}
                <h3 class="text-2xl font-semibold text-on-surface">Community Variations</h3>
              </div>
              <div class="grid grid-cols-1 gap-6 md:grid-cols-3">
                ${branches
                  .map((branch) => {
                    const branchAuthor = users[branch.authorId];
                    return `
                      <button type="button" data-nav="#/recipe/${branch.id}"
                        class="group cursor-pointer rounded-xl border border-outline-variant/20 bg-surface-container p-5 text-left shadow-sm transition-colors hover:border-primary/50 hover:shadow-md">
                        <div class="mb-3 flex items-start justify-between">
                          <span class="rounded-md px-2 py-1 text-xs font-semibold ${
                            branch.status === "pending"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-green-100 text-green-800"
                          }">${branch.status === "pending" ? "Waiting" : "Approved"}</span>
                          ${icon("arrow_outward", { className: "text-sm text-on-surface-variant transition-colors group-hover:text-primary" })}
                        </div>
                        <h4 class="mb-2 text-lg font-semibold text-on-surface">${escapeHtml(branch.title)}</h4>
                        <p class="mb-4 text-sm text-on-surface-variant">${escapeHtml(branch.changeNote ?? branch.description)}</p>
                        <div class="flex items-center gap-2">
                          ${branchAuthor?.avatar
                            ? `<img src="${escapeHtml(branchAuthor.avatar)}" alt="" class="h-6 w-6 rounded-full object-cover" />`
                            : `<div class="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-[10px] text-white">${escapeHtml(branchAuthor?.name?.[0] ?? "?")}</div>`}
                          <span class="text-xs text-on-surface-variant">by ${escapeHtml(branchAuthor?.handle ?? "unknown")}</span>
                        </div>
                      </button>`;
                  })
                  .join("")}
              </div>
            </section>`
          : ""
      }
    </main>`;
}

/* ---------- Commit / Recipe Form ---------- */
export function renderCommit(params = {}, uiState = {}) {
  const { isLoggedIn } = store.getState();
  if (!isLoggedIn) return ""; // router redirects

  if (uiState.committed) {
    const committed = uiState.committed;
    const isFork = Boolean(committed.parentRecipeId);
    return `
      <main class="mx-auto w-full max-w-2xl px-4 py-16 text-center md:px-12">
        <div class="pastel-mint sticky-note mx-auto max-w-md rotate-[-2deg] rounded-xl p-8">
          <div class="magnet mag-green"></div>
          ${icon("check_circle", { fill: true, className: "mt-2 text-6xl text-accent-green-dark" })}
          <h1 class="mt-4 font-hand text-3xl font-semibold text-on-surface">
            ${isFork ? "Submitted for approval!" : "Recipe sent for review!"}
          </h1>
          <p class="mt-3 text-on-surface-variant">
            "${escapeHtml(committed.title)}" is <strong>waiting for approval</strong>. It will appear on the fridge once an admin approves it.
          </p>
        </div>
        <div class="mt-10 flex flex-wrap justify-center gap-3">
          <button type="button" data-nav="#/recipe/${committed.id}" class="rounded-lg bg-accent-green px-5 py-2.5 font-semibold text-white shadow-sm transition-transform hover:-translate-y-0.5">View & review it</button>
          <a href="#/" class="rounded-lg border border-outline-variant/60 px-5 py-2.5 font-semibold text-on-surface-variant transition-colors hover:bg-surface-container">Back to the fridge</a>
        </div>
      </main>`;
  }

  const parent = params.fork ? store.getRecipe(params.fork) : undefined;
  const isFork = Boolean(parent);
  const initial = parent
    ? {
        title: `${parent.title} (my version)`,
        description: parent.description,
        ingredients: [...parent.ingredients],
        instructions: parent.instructions.map((s) => ({ ...s })),
        category: parent.category,
        cuisine: parent.cuisine,
        cookingTime: parent.cookingTime,
        difficulty: parent.difficulty,
        servings: parent.servings,
        tags: parent.tags.join(", "),
        image: parent.image,
        parentRecipeId: parent.id,
        changeNote: "",
      }
    : {
        title: "",
        description: "",
        ingredients: ["", "", ""],
        instructions: [{ title: "", text: "" }],
        category: "Dinner",
        cuisine: "",
        cookingTime: 30,
        difficulty: "Easy",
        servings: 2,
        tags: "",
        changeNote: "",
      };

  const form = uiState.form || initial;
  const error = uiState.error || "";
  const labelCls = "mb-1.5 block text-xs font-bold tracking-wider text-on-surface-variant uppercase";
  const inputCls = "w-full rounded-lg border border-outline-variant/60 bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none";

  return `
    <main class="mx-auto w-full max-w-3xl px-4 py-10 md:px-12">
      <header class="mb-8">
        <p class="mb-1 flex items-center gap-2 font-hand text-lg text-on-surface-variant">
          ${icon("edit_note", { className: "text-2xl" })}
          ${isFork ? "Make this recipe your way..." : "Write a new recipe..."}
        </p>
        <h1 class="text-4xl font-bold text-on-surface md:text-5xl">${isFork ? "Make it my way" : "Add a Recipe"}</h1>
        ${
          parent
            ? `<p class="mt-3 flex items-center gap-2 rounded-lg bg-surface-container px-4 py-3 text-sm text-on-surface-variant">
                ${icon("account_tree", { className: "text-primary" })}
                Starting from <a href="#/recipe/${parent.id}" class="font-semibold text-primary hover:underline">${escapeHtml(parent.title)}</a> — the original recipe is never changed.
              </p>`
            : ""
        }
      </header>
      <div class="notebook-lines rounded-xl border border-outline-variant/30 bg-paper p-5 shadow-lg md:p-8">
        <form id="recipe-form" class="space-y-8" data-is-fork="${isFork}" data-parent-id="${parent?.id || ""}" data-image="${escapeHtml(form.image || "")}">
          <section>
            <label for="title" class="${labelCls}">Recipe name</label>
            <input id="title" name="title" type="text" value="${escapeHtml(form.title)}" placeholder="e.g. Grandma's Cinnamon Rolls" class="${inputCls} font-hand !text-2xl !py-3" />
            <label for="description" class="${labelCls} mt-4">Description</label>
            <textarea id="description" name="description" rows="2" placeholder="What makes this recipe special?" class="${inputCls}">${escapeHtml(form.description)}</textarea>
          </section>
          ${
            isFork
              ? `<section class="rounded-xl border border-amber-300/60 bg-amber-50 p-4">
                  <label for="changeNote" class="${labelCls}">
                    <span class="flex items-center gap-1 text-amber-800">${icon("fork_right", { className: "text-[16px]" })} What changed?</span>
                  </label>
                  <textarea id="changeNote" name="changeNote" rows="2" placeholder="e.g. Added blueberries, reduced sugar, made it vegan..." class="${inputCls}">${escapeHtml(form.changeNote || "")}</textarea>
                </section>`
              : ""
          }
          <section class="grid grid-cols-2 gap-4 md:grid-cols-4">
            <div>
              <label for="category" class="${labelCls}">Category</label>
              <select id="category" name="category" class="${inputCls}">
                ${CATEGORIES.map((c) => `<option ${form.category === c ? "selected" : ""}>${c}</option>`).join("")}
              </select>
            </div>
            <div>
              <label for="cuisine" class="${labelCls}">Cuisine</label>
              <input id="cuisine" name="cuisine" type="text" value="${escapeHtml(form.cuisine)}" placeholder="Italian, Thai..." class="${inputCls}" />
            </div>
            <div>
              <label for="time" class="${labelCls}">Time (minutes)</label>
              <input id="time" name="cookingTime" type="number" min="1" value="${form.cookingTime}" class="${inputCls}" />
            </div>
            <div>
              <label for="servings" class="${labelCls}">Servings</label>
              <input id="servings" name="servings" type="number" min="1" value="${form.servings}" class="${inputCls}" />
            </div>
          </section>
          <section>
            <span class="${labelCls}">Difficulty</span>
            <div class="flex gap-2" id="difficulty-group">
              ${["Easy", "Medium", "Hard"]
                .map(
                  (d) => `
                <button type="button" data-difficulty="${d}" class="rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${
                  form.difficulty === d
                    ? "bg-primary text-white shadow-sm"
                    : "bg-surface-container text-on-surface-variant hover:bg-surface-container-high"
                }">${d}</button>`,
                )
                .join("")}
            </div>
            <input type="hidden" name="difficulty" id="difficulty-input" value="${escapeHtml(form.difficulty)}" />
          </section>
          <section class="rounded-xl border border-outline-variant/40 bg-paper p-5 shadow-sm">
            <h3 class="mb-4 font-hand text-xl font-semibold text-primary">What you'll need</h3>
            <div class="space-y-2" id="ingredients-list">
              ${form.ingredients
                .map(
                  (ing, index) => `
                <div class="flex items-center gap-2" data-ingredient-row>
                  <span class="h-2 w-2 shrink-0 rounded-full bg-accent-green/60"></span>
                  <input type="text" name="ingredient" value="${escapeHtml(ing)}" placeholder="Ingredient ${index + 1} — e.g. 2 cups flour"
                    class="w-full rounded-lg border border-outline-variant/60 bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none" />
                  <button type="button" data-remove-ingredient class="rounded-full p-1.5 text-on-surface-variant transition-colors hover:bg-error/10 hover:text-error">${icon("close", { className: "text-[18px]" })}</button>
                </div>`,
                )
                .join("")}
            </div>
            <button type="button" id="add-ingredient" class="mt-1 flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-semibold text-accent-green-dark transition-colors hover:bg-accent-green/10">
              ${icon("add", { className: "text-[18px]" })} Add ingredient
            </button>
          </section>
          <section class="rounded-xl border border-outline-variant/40 bg-paper p-5 shadow-sm">
            <h3 class="mb-4 font-hand text-xl font-semibold text-primary">The process</h3>
            <div class="space-y-4" id="steps-list">
              ${form.instructions
                .map(
                  (step, index) => `
                <div class="flex gap-3" data-step-row>
                  <div class="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-outline-variant/50 bg-primary-container font-bold text-primary step-num">${index + 1}</div>
                  <div class="w-full space-y-2">
                    <input type="text" name="step-title" value="${escapeHtml(step.title)}" placeholder="Step title (optional)" class="${inputCls} font-semibold" />
                    <textarea name="step-text" rows="2" placeholder="Describe this step..." class="${inputCls}">${escapeHtml(step.text)}</textarea>
                  </div>
                  <button type="button" data-remove-step class="mt-1 h-8 rounded-full p-1.5 text-on-surface-variant transition-colors hover:bg-error/10 hover:text-error">${icon("close", { className: "text-[18px]" })}</button>
                </div>`,
                )
                .join("")}
            </div>
            <button type="button" id="add-step" class="mt-3 flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-semibold text-accent-green-dark transition-colors hover:bg-accent-green/10">
              ${icon("add", { className: "text-[18px]" })} Add step
            </button>
          </section>
          <section>
            <label for="tags" class="${labelCls}">Tags (comma separated)</label>
            <input id="tags" name="tags" type="text" value="${escapeHtml(form.tags)}" placeholder="quick, vegetarian, comfort..." class="${inputCls}" />
          </section>
          ${
            error
              ? `<p class="flex items-center gap-2 rounded-lg bg-error/10 px-4 py-3 text-sm font-semibold text-error">${icon("error", { className: "text-[18px]" })} ${escapeHtml(error)}</p>`
              : ""
          }
          <button type="submit" class="flex w-full transform items-center justify-center gap-2 rounded-xl bg-accent-green py-4 text-lg font-bold text-white shadow-md transition-all hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.98]">
            ${icon("commit", { className: "text-2xl" })}
            ${isFork ? "Submit for Approval" : "Add Recipe"}
          </button>
          <p class="text-center text-xs text-on-surface-variant">
            Your ${isFork ? "version" : "recipe"} will wait for approval before it hits the fridge. The original is never overwritten.
          </p>
        </form>
      </div>
    </main>`;
}

/* ---------- Saved ---------- */
const SPINE_COLORS = ["#c0392b", "#2e6b5e", "#8e5ba6", "#b9770e", "#34558b", "#6d4c41"];

export function renderSaved() {
  const { recipes, savedIds, isLoggedIn } = store.getState();
  if (!isLoggedIn) {
    return `
      <main class="mx-auto max-w-lg px-4 py-20 text-center md:px-12">
        <div class="pastel-yellow sticky-note relative mx-auto rounded-xl p-8">
          <div class="magnet mag-red"></div>
          ${icon("auto_stories", { className: "text-5xl text-on-surface-variant/50" })}
          <h1 class="mt-4 font-hand text-3xl font-semibold text-on-surface">Your cookbook shelf is locked</h1>
          <p class="mt-2 text-sm text-on-surface-variant">Log in to save recipes and pull them down whenever you're hungry.</p>
          <a href="#/login" class="mt-6 inline-flex items-center gap-2 rounded-lg bg-accent-green px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-transform hover:-translate-y-0.5">
            ${icon("door_open")} Log in to unlock
          </a>
        </div>
      </main>`;
  }

  const saved = recipes.filter((r) => savedIds.includes(r.id));
  const shelves = [];
  for (let i = 0; i < saved.length; i += 4) shelves.push(saved.slice(i, i + 4));

  return `
    <main class="mx-auto w-full max-w-5xl px-4 py-10 md:px-12">
      <header class="mb-12">
        <h1 class="mb-2 text-4xl font-bold text-on-surface md:text-5xl">Saved Recipes</h1>
        <p class="text-lg text-on-surface-variant">Your personal cookbook shelf. Pull a book down to start cooking.</p>
      </header>
      ${
        saved.length === 0
          ? `<div class="py-20 text-center">
              ${icon("auto_stories", { className: "text-6xl text-on-surface-variant/40" })}
              <p class="mt-4 font-hand text-2xl text-on-surface-variant">The shelf is empty — save a recipe and it'll appear here.</p>
            </div>`
          : `<div class="space-y-4">
              ${shelves
                .map(
                  (shelf, shelfIndex) => `
                <div>
                  <div class="flex items-end justify-center gap-4 px-6 md:justify-start md:px-10">
                    ${shelf
                      .map((recipe, bookIndex) => {
                        const decor = noteDecor(recipe.id);
                        const spine = SPINE_COLORS[(shelfIndex * 4 + bookIndex) % SPINE_COLORS.length];
                        return `
                          <button type="button" data-nav="#/recipe/${recipe.id}" title="${escapeHtml(recipe.title)}"
                            style="background-color:${spine};transform:rotate(${decor.rotation * 0.3}deg)"
                            class="group relative h-48 w-16 cursor-pointer rounded-t-sm rounded-b-[2px] shadow-md transition-all duration-300 hover:-translate-y-3 hover:shadow-xl md:h-56 md:w-20">
                            <div class="absolute inset-x-0 top-3 h-1.5 bg-white/25"></div>
                            <div class="absolute inset-x-0 bottom-3 h-1.5 bg-white/25"></div>
                            <span class="book-spine-title absolute inset-0 flex items-center justify-center px-1 text-center font-hand text-xs leading-tight font-semibold break-words text-white md:text-sm">${escapeHtml(recipe.title)}</span>
                            <span role="button" tabindex="0" aria-label="Remove ${escapeHtml(recipe.title)} from shelf"
                              data-toggle-save="${recipe.id}" data-stop
                              class="absolute -top-2 -right-2 hidden h-6 w-6 items-center justify-center rounded-full bg-error text-white shadow-md group-hover:flex">
                              ${icon("close", { className: "text-[14px]" })}
                            </span>
                          </button>`;
                      })
                      .join("")}
                  </div>
                  <div class="wood-shelf h-4 w-full"></div>
                </div>`,
                )
                .join("")}
            </div>`
      }
    </main>`;
}

/* ---------- Leaderboard ---------- */
export function renderLeaderboard(params = {}) {
  const ranking = params.ranking || "Highest Reputation";
  const RANKINGS = ["Highest Reputation", "Most Remixed", "Most Approved Recipes"];
  const MEDALS = ["🥇", "🥈", "🥉"];
  const { users, recipes } = store.getState();

  const byUser = new Map();
  for (const r of recipes) {
    const s = byUser.get(r.authorId) ?? { forks: 0, approved: 0 };
    s.forks += r.forkCount;
    if (r.status === "approved") s.approved += 1;
    byUser.set(r.authorId, s);
  }

  const all = Object.values(users);
  const score = (u) => {
    const s = byUser.get(u.id) ?? { forks: 0, approved: 0 };
    if (ranking === "Most Remixed") return s.forks;
    if (ranking === "Most Approved Recipes") return s.approved;
    return u.reputation;
  };
  const ranked = [...all].sort((a, b) => score(b) - score(a));

  const statLabel = (u) => {
    const s = byUser.get(u.id) ?? { forks: 0, approved: 0 };
    if (ranking === "Most Remixed") return `${s.forks} versions`;
    if (ranking === "Most Approved Recipes")
      return `${s.approved} approved recipe${s.approved === 1 ? "" : "s"}`;
    return `${u.reputation.toLocaleString()} rep`;
  };

  return `
    <main class="mx-auto w-full max-w-4xl px-4 py-10 md:px-12">
      <header class="mb-8">
        <h1 class="mb-2 flex items-center gap-3 text-4xl font-bold text-on-surface md:text-5xl">
          ${icon("trophy", { fill: true, className: "text-amber-500" })} Top Chefs
        </h1>
        <p class="text-lg text-on-surface-variant">The community members keeping this fridge legendary.</p>
        <div class="mt-6 flex flex-wrap gap-2">
          ${RANKINGS.map((r) => `
            <button type="button" data-leaderboard-rank="${escapeHtml(r)}"
              class="rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${
                ranking === r
                  ? "bg-primary text-white shadow-sm"
                  : "bg-surface-container text-on-surface-variant hover:bg-surface-container-highest"
              }">${escapeHtml(r)}</button>`).join("")}
        </div>
      </header>
      <ol class="space-y-3">
        ${ranked
          .map(
            (user, index) => `
          <li class="flex items-center gap-4 rounded-xl border p-4 shadow-sm transition-transform hover:-translate-y-0.5 ${
            index === 0
              ? "border-amber-300 bg-gradient-to-r from-amber-50 to-paper"
              : "border-outline-variant/40 bg-white"
          }">
            <span class="w-10 text-center text-2xl font-bold text-on-surface-variant">${MEDALS[index] ?? index + 1}</span>
            ${avatarHtml(user, "h-12 w-12")}
            <div class="min-w-0 flex-grow">
              <p class="truncate font-semibold text-on-surface">
                ${escapeHtml(user.name)}
                <span class="ml-2 text-sm font-normal text-on-surface-variant">${escapeHtml(user.handle)}</span>
              </p>
              <div class="mt-1 flex flex-wrap gap-1">
                ${user.badges
                  .slice(0, 3)
                  .map(
                    (badge) =>
                      `<span class="rounded-full bg-surface-container px-2 py-0.5 text-[10px] font-semibold text-on-surface-variant">${escapeHtml(badge)}</span>`,
                  )
                  .join("")}
              </div>
            </div>
            <span class="shrink-0 rounded-full bg-accent-green/10 px-3 py-1.5 text-sm font-bold text-accent-green-dark">${escapeHtml(statLabel(user))}</span>
          </li>`,
          )
          .join("")}
      </ol>
    </main>`;
}

/* ---------- Notifications ---------- */
const TYPE_META = {
  approved: { icon: "verified", className: "bg-green-100 text-green-700" },
  pending: { icon: "pending_actions", className: "bg-amber-100 text-amber-700" },
  forked: { icon: "fork_right", className: "bg-blue-100 text-blue-700" },
  saved: { icon: "bookmark_added", className: "bg-purple-100 text-purple-700" },
  comment: { icon: "chat_bubble", className: "bg-pink-100 text-pink-700" },
  badge: { icon: "military_tech", className: "bg-orange-100 text-orange-700" },
};

export function renderNotifications() {
  const { notifications, unreadCount, currentUser } = store.getState();
  return `
    <main class="mx-auto w-full max-w-3xl px-4 py-10 md:px-12">
      <header class="mb-8 flex items-end justify-between">
        <div>
          <h1 class="mb-2 text-4xl font-bold text-on-surface md:text-5xl">Notifications</h1>
          <p class="text-lg text-on-surface-variant">
            ${unreadCount > 0 ? `${unreadCount} new note${unreadCount === 1 ? "" : "s"} on the fridge.` : "All caught up. The fridge is quiet."}
          </p>
        </div>
        ${
          unreadCount > 0
            ? `<button type="button" data-mark-all-read class="rounded-lg border border-outline-variant/60 px-4 py-2 text-sm font-semibold text-on-surface-variant transition-colors hover:bg-surface-container">Mark all read</button>`
            : ""
        }
      </header>
      <ul class="space-y-3">
        ${notifications
          .map((n) => {
            const meta = TYPE_META[n.type] || TYPE_META.comment;
            const recipe = n.recipeId ? store.getRecipe(n.recipeId) : undefined;
            const needsReview =
              n.type === "pending" &&
              recipe?.status === "pending" &&
              currentUser?.role === "admin";
            return `
              <li class="flex items-start gap-4 rounded-xl border p-4 transition-colors ${
                n.read
                  ? "border-outline-variant/30 bg-surface-container-low"
                  : "border-outline-variant/50 bg-white shadow-sm"
              }">
                <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${meta.className}">
                  ${icon(meta.icon, { className: "text-[20px]" })}
                </span>
                <div class="min-w-0 flex-grow">
                  <p class="text-sm ${n.read ? "text-on-surface-variant" : "font-semibold text-on-surface"}">${escapeHtml(n.message)}</p>
                  <p class="mt-1 text-xs text-on-surface-variant/70">${escapeHtml(n.time)}</p>
                  ${
                    recipe
                      ? `<div class="mt-2 flex gap-2">
                          <button type="button" data-nav="#/recipe/${recipe.id}" class="rounded-lg bg-surface-container px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-surface-container-highest">View recipe</button>
                          ${
                            needsReview
                              ? `<button type="button" data-approve="${recipe.id}" class="rounded-lg bg-accent-green px-3 py-1.5 text-xs font-bold text-white shadow-sm transition-transform hover:-translate-y-0.5">Approve now</button>`
                              : ""
                          }
                        </div>`
                      : ""
                  }
                </div>
                ${!n.read ? `<span class="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-accent-green"></span>` : ""}
              </li>`;
          })
          .join("")}
      </ul>
    </main>`;
}

/* ---------- Profile ---------- */
const WEEKS = 26;

function toDayKey(iso) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function levelFromCount(count) {
  if (count >= 3) return 3;
  if (count === 2) return 2;
  if (count === 1) return 1;
  return 0;
}

function buildContributionMap(recipes) {
  const map = new Map();
  const bump = (iso, title) => {
    const key = toDayKey(iso);
    const entry = map.get(key) ?? { count: 0, titles: [] };
    entry.count += 1;
    if (!entry.titles.includes(title)) entry.titles.push(title);
    map.set(key, entry);
  };
  for (const recipe of recipes) {
    bump(recipe.createdAt, recipe.title);
    if (
      recipe.status === "approved" &&
      toDayKey(recipe.updatedAt) !== toDayKey(recipe.createdAt)
    ) {
      bump(recipe.updatedAt, recipe.title);
    }
  }
  return map;
}

export function renderProfile() {
  const { currentUser, recipes, isLoggedIn } = store.getState();
  if (!isLoggedIn || !currentUser) {
    return `
      <main class="mx-auto max-w-lg px-4 py-20 text-center md:px-12">
        <div class="pastel-mint sticky-note relative mx-auto rounded-xl p-8">
          <div class="magnet mag-green"></div>
          ${icon("person", { className: "text-5xl text-on-surface-variant/50" })}
          <h1 class="mt-4 font-hand text-3xl font-semibold text-on-surface">Log in to see your kitchen profile</h1>
          <p class="mt-2 text-sm text-on-surface-variant">Your recipes, badges, and contribution heat map live behind the fridge door.</p>
          <a href="#/login" class="mt-6 inline-flex items-center gap-2 rounded-lg bg-accent-green px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-transform hover:-translate-y-0.5">
            ${icon("door_open")} Come into the kitchen
          </a>
        </div>
      </main>`;
  }

  const myRecipes = recipes.filter((r) => r.authorId === currentUser.id);
  const approvedCount = myRecipes.filter((r) => r.status === "approved").length;
  const branchCount = myRecipes.filter((r) => r.parentRecipeId).length;
  const contributions = buildContributionMap(myRecipes);

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const dayOfWeek = today.getDay();
  const gridStart = new Date(today);
  gridStart.setDate(today.getDate() - dayOfWeek - (WEEKS - 1) * 7);

  let gridHtml = "";
  for (let week = 0; week < WEEKS; week++) {
    let col = "";
    for (let day = 0; day < 7; day++) {
      const cell = new Date(gridStart);
      cell.setDate(gridStart.getDate() + week * 7 + day);
      const key = `${cell.getFullYear()}-${cell.getMonth()}-${cell.getDate()}`;
      const entry = contributions.get(key);
      const count = entry?.count ?? 0;
      const level = levelFromCount(count);
      const dateLabel = cell.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
      const title =
        count > 0
          ? `${dateLabel}: ${count} — ${entry?.titles.join(", ")}`
          : `${dateLabel}: No contributions`;
      col += `<div title="${escapeHtml(title)}" class="h-3.5 w-3.5 rounded-[3px] contrib-${level}"></div>`;
    }
    gridHtml += `<div class="flex flex-col gap-1">${col}</div>`;
  }

  return `
    <main class="mx-auto w-full max-w-5xl px-4 py-10 md:px-12">
      <section class="notebook-lines relative mb-10 rounded-xl border border-outline-variant/30 bg-paper p-6 shadow-lg md:p-8">
        <div class="absolute -top-2 left-10 flex h-8 w-8 items-center justify-center rounded-full border border-red-500 bg-red-400 shadow-md">
          ${icon("favorite", { fill: true, className: "text-sm text-white" })}
        </div>
        <div class="flex flex-col items-center gap-6 md:flex-row md:items-start">
          ${
            currentUser.avatar
              ? `<img src="${escapeHtml(currentUser.avatar)}" alt="${escapeHtml(currentUser.name)}" class="h-28 w-28 rotate-[-2deg] rounded-xl border-4 border-white object-cover shadow-md" />`
              : `<div class="flex h-28 w-28 rotate-[-2deg] items-center justify-center rounded-xl border-4 border-white bg-primary font-hand text-4xl text-white shadow-md">${escapeHtml(currentUser.name[0])}</div>`
          }
          <div class="flex-grow text-center md:text-left">
            <h1 class="font-hand text-4xl font-semibold text-on-surface">${escapeHtml(currentUser.name)}</h1>
            <p class="text-on-surface-variant">
              ${escapeHtml(currentUser.handle)} ·
              <span class="font-semibold text-amber-700 capitalize">${escapeHtml(currentUser.role)}</span>
            </p>
            <p class="mx-auto mt-3 max-w-xl text-sm text-on-surface-variant md:mx-0">${escapeHtml(currentUser.bio)}</p>
            <div class="mt-4 flex flex-wrap justify-center gap-1.5 md:justify-start">
              ${currentUser.badges
                .map(
                  (badge) => `
                <span class="flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
                  ${icon("military_tech", { className: "text-[14px]" })} ${escapeHtml(badge)}
                </span>`,
                )
                .join("")}
            </div>
            <button type="button" data-logout class="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-outline-variant/60 px-3 py-1.5 text-sm font-semibold text-on-surface-variant transition-colors hover:bg-surface-container">
              ${icon("logout", { className: "text-[16px]" })} Log out
            </button>
          </div>
          <div class="grid shrink-0 grid-cols-3 gap-4 text-center md:grid-cols-1">
            <div>
              <p class="text-2xl font-bold text-accent-green-dark">${currentUser.reputation.toLocaleString()}</p>
              <p class="text-xs font-semibold tracking-wide text-on-surface-variant uppercase">Reputation</p>
            </div>
            <div>
              <p class="text-2xl font-bold text-on-surface">${currentUser.followers}</p>
              <p class="text-xs font-semibold tracking-wide text-on-surface-variant uppercase">Followers</p>
            </div>
            <div>
              <p class="text-2xl font-bold text-on-surface">${currentUser.following}</p>
              <p class="text-xs font-semibold tracking-wide text-on-surface-variant uppercase">Following</p>
            </div>
          </div>
        </div>
      </section>
      <section class="mb-10 rounded-xl border border-outline-variant/40 bg-white p-6 shadow-sm">
        <h2 class="mb-1 flex items-center gap-2 text-xl font-semibold text-on-surface">
          ${icon("calendar_month", { className: "text-primary" })} Kitchen Contributions
        </h2>
        <p class="mb-4 text-sm text-on-surface-variant">
          ${approvedCount} recipes approved · ${branchCount} versions · ${myRecipes.length} total recipes
        </p>
        <div class="no-scrollbar overflow-x-auto">
          <div class="flex w-max gap-1">${gridHtml}</div>
        </div>
        <div class="mt-3 flex items-center justify-end gap-1 text-xs text-on-surface-variant">
          Less
          <span class="h-3 w-3 rounded-[3px] contrib-0"></span>
          <span class="h-3 w-3 rounded-[3px] contrib-1"></span>
          <span class="h-3 w-3 rounded-[3px] contrib-2"></span>
          <span class="h-3 w-3 rounded-[3px] contrib-3"></span>
          More
        </div>
      </section>
      <section>
        <h2 class="mb-6 flex items-center gap-2 text-2xl font-semibold text-on-surface">
          ${icon("sticky_note_2", { className: "text-primary" })} My Recipes
        </h2>
        ${
          myRecipes.length === 0
            ? `<p class="py-10 text-center font-hand text-2xl text-on-surface-variant">No recipes yet — go stick something on the fridge!</p>`
            : `<div class="masonry">${myRecipes
                .map((recipe) => {
                  let footer;
                  if (recipe.status === "pending") {
                    footer = `<span class="rounded-full bg-amber-100 px-2 py-1 text-xs font-bold text-amber-800">Waiting for Approval</span>`;
                  } else if (recipe.status === "rejected") {
                    footer = `<span class="rounded-full bg-red-100 px-2 py-1 text-xs font-bold text-red-800">Changes Requested</span>`;
                  } else {
                    footer = `<span class="rounded-full bg-green-100 px-2 py-1 text-xs font-bold text-green-800">Live · v${recipe.version}</span>`;
                  }
                  return `<div class="masonry-item">${stickyNoteHtml(recipe, { footer })}</div>`;
                })
                .join("")}</div>`
        }
      </section>
    </main>`;
}

/* ---------- Login ---------- */
const PICKABLE = mockUsers.filter((u) =>
  ["u-you", "u-nimali", "u-sarah", "u-mark", "u-anna", "u-dave"].includes(u.id),
);

export function renderLogin(params = {}) {
  const { isLoggedIn } = store.getState();
  if (isLoggedIn) return ""; // router redirects

  const selectedId = params.selectedId || PICKABLE[0]?.id || "u-you";
  const selected = PICKABLE.find((u) => u.id === selectedId) ?? PICKABLE[0];

  return `
    <main class="fridge-texture mx-auto flex w-full max-w-lg flex-col items-center px-4 py-12 md:px-12">
      <div class="pastel-mint sticky-note relative w-full rotate-[-1deg] rounded-xl p-6 shadow-lg md:p-8">
        <div class="magnet mag-green"></div>
        <div class="mb-6 flex flex-col items-center text-center">
          <img src="${LOGO}" alt="KitchenBoard" class="mb-4 h-14 w-auto object-contain" />
          <h1 class="font-hand text-3xl font-semibold text-on-surface md:text-4xl">Come into the kitchen</h1>
          <p class="mt-2 text-sm text-on-surface-variant">Pick a chef, type any password — it unlocks the fridge door.</p>
        </div>
        <form id="login-form" class="space-y-5">
          <fieldset>
            <legend class="mb-3 text-xs font-bold tracking-wide text-on-surface-variant uppercase">Who's cooking today?</legend>
            <div class="grid grid-cols-3 gap-3">
              ${PICKABLE.map((user) => {
                const active = selectedId === user.id;
                return `
                  <button type="button" data-pick-chef="${user.id}"
                    class="flex flex-col items-center gap-1.5 rounded-xl border-2 p-2 transition-all ${
                      active
                        ? "border-accent-green bg-white shadow-md"
                        : "border-transparent bg-white/50 hover:border-outline-variant/50"
                    }">
                    ${
                      user.avatar
                        ? `<img src="${escapeHtml(user.avatar)}" alt="${escapeHtml(user.name)}" class="h-12 w-12 rounded-full object-cover" />`
                        : `<div class="flex h-12 w-12 items-center justify-center rounded-full bg-primary font-hand text-lg text-white">${escapeHtml(user.name[0])}</div>`
                    }
                    <span class="text-center text-xs font-semibold leading-tight text-on-surface">${escapeHtml(user.name.split(" ")[0])}</span>
                    ${user.role === "admin" ? `<span class="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-800">Admin</span>` : ""}
                  </button>`;
              }).join("")}
            </div>
            ${
              selected
                ? `<p class="mt-2 text-center text-xs text-on-surface-variant">Signing in as <span class="font-semibold text-on-surface">${escapeHtml(selected.name)}</span> (${escapeHtml(selected.handle)})</p>`
                : ""
            }
            <input type="hidden" id="selected-chef" value="${escapeHtml(selectedId)}" />
          </fieldset>
          <div>
            <label for="handle" class="mb-1 block text-xs font-bold tracking-wide text-on-surface-variant uppercase">Or type a handle</label>
            <input id="handle" type="text" placeholder="@lanka_kitchen"
              class="w-full rounded-lg border border-outline-variant/60 bg-white px-3 py-2.5 text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:border-accent-green focus:outline-none" />
          </div>
          <div>
            <label for="password" class="mb-1 block text-xs font-bold tracking-wide text-on-surface-variant uppercase">Password</label>
            <input id="password" type="password" placeholder="anything works"
              class="w-full rounded-lg border border-outline-variant/60 bg-white px-3 py-2.5 text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:border-accent-green focus:outline-none" />
            <p class="mt-1.5 flex items-center gap-1 text-xs text-on-surface-variant">
              ${icon("lock_open", { className: "text-[14px]" })}
              Any password unlocks the fridge door — this is mock auth.
            </p>
          </div>
          <button type="submit" class="flex w-full items-center justify-center gap-2 rounded-lg bg-accent-green py-3 text-sm font-bold text-white shadow-md transition-all hover:-translate-y-0.5 hover:shadow-lg active:scale-95">
            ${icon("door_open")} Open the fridge
          </button>
        </form>
      </div>
      <p class="mt-8 text-center text-sm text-on-surface-variant">
        Just browsing? <a href="#/" class="font-semibold text-primary hover:underline">Peek at recipes without logging in →</a>
      </p>
    </main>`;
}

/* ---------- 404 ---------- */
export function renderNotFound() {
  return `
    <main class="mx-auto max-w-lg px-4 py-24 text-center">
      <a href="#/" aria-label="KitchenBoard" class="mb-8 inline-block">
        <img src="${LOGO}" alt="KitchenBoard" class="mx-auto h-16 w-auto object-contain" />
      </a>
      <div class="pastel-yellow sticky-note mx-auto max-w-sm rotate-[-2deg] rounded-xl p-8">
        <div class="magnet mag-red"></div>
        ${icon("search_off", { className: "mt-2 text-5xl text-on-surface-variant/50" })}
        <h1 class="mt-3 font-hand text-3xl font-semibold text-on-surface">404 — note not found</h1>
        <p class="mt-2 text-sm text-on-surface-variant">This sticky note must have fallen behind the fridge.</p>
      </div>
      <a href="#/" class="mt-8 inline-block rounded-lg bg-accent-green px-5 py-2.5 font-semibold text-white shadow-sm transition-transform hover:-translate-y-0.5">Back to the fridge</a>
    </main>`;
}
