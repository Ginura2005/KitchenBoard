/** Reusable UI render helpers — sticky notes, cards, nav, votes, etc. */

import { noteDecor } from "./noteStyle.js";
import * as store from "./store.js";

const LOGO = "assets/kitchenboard-logo.png";

export function icon(name, { fill = false, className = "" } = {}) {
  return `<span class="material-symbols-outlined ${fill ? "fill-icon" : ""} ${className}" aria-hidden="true">${name}</span>`;
}

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function formatCount(n) {
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(n);
}

export function avatarHtml(user, sizeClass = "h-9 w-9") {
  if (!user) {
    return `<div class="flex ${sizeClass} items-center justify-center rounded-full bg-primary font-hand text-sm text-white">?</div>`;
  }
  if (user.avatar) {
    return `<img src="${escapeHtml(user.avatar)}" alt="${escapeHtml(user.name)}" class="${sizeClass} rounded-full border border-outline-variant object-cover" />`;
  }
  return `<div class="flex ${sizeClass} items-center justify-center rounded-full border border-outline-variant bg-primary font-hand text-sm text-white">${escapeHtml(user.name[0])}</div>`;
}

export function recipeImageHtml(src, alt, className = "") {
  if (!src) {
    return `<div role="img" aria-label="${escapeHtml(alt)}" class="flex items-center justify-center bg-gradient-to-br from-[#ffe3cf] via-[#fff9c4] to-[#cdeeea] ${className}">${icon("skillet", { className: "text-4xl text-on-surface-variant/40" })}</div>`;
  }
  return `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" loading="lazy" class="${className}" onerror="this.onerror=null;this.style.display='none';this.insertAdjacentHTML('afterend','<div role=img aria-label=&quot;${escapeHtml(alt)}&quot; class=&quot;flex items-center justify-center bg-gradient-to-br from-[#ffe3cf] via-[#fff9c4] to-[#cdeeea] ${className}&quot;><span class=&quot;material-symbols-outlined text-4xl text-on-surface-variant/40&quot;>skillet</span></div>')" />`;
}

export function fastenerHtml(decor) {
  if (decor.fastener === "magnet") {
    return `<div class="magnet ${decor.magnet}"></div>`;
  }
  return `<div class="tape"></div>`;
}

export function stickyNoteHtml(recipe, { footer = "" } = {}) {
  const decor = noteDecor(recipe.id);
  return `
    <button type="button" data-nav="#/recipe/${escapeHtml(recipe.id)}"
      style="transform: rotate(${decor.rotation}deg)"
      class="sticky-note note-in w-full cursor-pointer rounded-lg p-4 text-left ${decor.pastel}">
      ${fastenerHtml(decor)}
      <h3 class="mt-2 mb-3 text-center font-hand text-xl leading-tight font-semibold text-on-surface">${escapeHtml(recipe.title)}</h3>
      <div class="relative mb-3 h-32 w-full overflow-hidden rounded border border-black/10 bg-white">
        ${recipeImageHtml(recipe.image, recipe.title, "h-full w-full object-cover")}
      </div>
      <div class="flex items-center justify-between text-xs font-semibold tracking-wide text-on-surface-variant">
        <span class="flex items-center gap-1">${icon("timer", { className: "text-[16px]" })} ${recipe.cookingTime}m</span>
        <span class="flex items-center gap-1">${icon("bar_chart", { className: "text-[16px]" })} ${escapeHtml(recipe.difficulty)}</span>
        <span class="flex items-center gap-1">${icon("fork_right", { className: "text-[16px]" })} ${recipe.forkCount}</span>
      </div>
      ${footer ? `<div class="mt-2 flex justify-center">${footer}</div>` : ""}
    </button>`;
}

const BADGE_META = {
  trending: { label: "TRENDING", icon: "local_fire_department", className: "bg-orange-500 text-white" },
  "most-forked": { label: "MOST REMIXED", icon: "fork_right", className: "bg-primary text-white" },
  "editors-pick": { label: "EDITOR'S PICK", icon: "star", className: "bg-amber-500 text-white" },
  "recently-approved": { label: "RECENTLY APPROVED", icon: "verified", className: "bg-accent-green text-white" },
};

export function voteControlsHtml(recipe) {
  const { votes } = store.getState();
  const current = votes[recipe.id];
  return `
    <div class="flex items-center gap-1" data-vote-controls="${escapeHtml(recipe.id)}">
      <button type="button" aria-label="Upvote" data-vote="1" data-recipe-id="${escapeHtml(recipe.id)}"
        class="flex items-center gap-1 rounded-full px-2 py-1 text-sm font-semibold transition-colors ${
          current === 1
            ? "bg-accent-green/15 text-accent-green-dark"
            : "text-on-surface-variant hover:text-accent-green-dark hover:bg-accent-green/10"
        }">
        ${icon("keyboard_arrow_up", { className: "text-[20px]" })}
        ${formatCount(store.voteScore(recipe))}
      </button>
      <button type="button" aria-label="Downvote" data-vote="-1" data-recipe-id="${escapeHtml(recipe.id)}"
        class="rounded-full p-1 transition-colors ${
          current === -1
            ? "bg-error/10 text-error"
            : "text-on-surface-variant hover:text-error hover:bg-error/10"
        }">
        ${icon("keyboard_arrow_down", { className: "text-[20px]" })}
      </button>
    </div>`;
}

export function recipeCardHtml(recipe, { showDelete = false } = {}) {
  const { users } = store.getState();
  const author = users[recipe.authorId];
  const decor = noteDecor(recipe.id);
  const badge = recipe.badge ? BADGE_META[recipe.badge] : undefined;
  const saved = store.isSaved(recipe.id);

  return `
    <article class="sticky-note note-in relative rounded-lg p-3 ${decor.pastel}"
      style="transform: rotate(${decor.rotation * 0.4}deg)">
      ${fastenerHtml(decor)}
      ${
        badge
          ? `<div class="absolute top-4 right-4 z-10 flex items-center gap-1 rounded px-2 py-1 text-[10px] font-bold tracking-wider shadow-sm ${badge.className}">
              ${icon(badge.icon, { fill: true, className: "text-[12px]" })}
              ${badge.label}
            </div>`
          : ""
      }
      ${
        recipe.status === "pending"
          ? `<div class="absolute top-4 left-4 z-10 rounded bg-amber-100 px-2 py-1 text-[10px] font-bold tracking-wider text-amber-800 shadow-sm">WAITING FOR APPROVAL</div>`
          : ""
      }
      <div role="link" tabindex="0" data-nav="#/recipe/${escapeHtml(recipe.id)}"
        class="group relative mb-3 cursor-pointer overflow-hidden rounded">
        ${recipeImageHtml(recipe.image, recipe.title, "aspect-[4/3] w-full object-cover transition-transform duration-500 group-hover:scale-105")}
        <div class="glass-panel absolute right-0 bottom-0 left-0 border-t border-white/20 p-3">
          <h3 class="font-hand text-lg leading-tight font-semibold text-on-surface">${escapeHtml(recipe.title)}</h3>
          <p class="mt-1 flex items-center gap-2 text-xs text-on-surface-variant">
            <span class="flex items-center gap-1">${icon("person", { className: "text-[14px]" })} ${escapeHtml(author?.handle ?? "unknown")}</span>
            <span class="flex items-center gap-1">${icon("timer", { className: "text-[14px]" })} ${recipe.cookingTime}m</span>
            <span class="rounded-full bg-surface-container px-2 py-0.5 text-[10px] font-semibold">${escapeHtml(recipe.category)}</span>
          </p>
        </div>
      </div>
      <div class="flex items-center justify-between border-t border-on-surface/10 px-1 pt-2">
        ${voteControlsHtml(recipe)}
        <div class="flex items-center gap-1">
          <button type="button" aria-label="Make it my way" title="Make it my way"
            data-require-auth data-nav="#/commit?fork=${escapeHtml(recipe.id)}"
            class="rounded-full p-1.5 text-on-surface-variant transition-colors hover:bg-surface-container hover:text-primary">
            ${icon("fork_right", { className: "text-[18px]" })}
          </button>
          <button type="button" aria-label="${saved ? "Unsave recipe" : "Save recipe"}"
            data-toggle-save="${escapeHtml(recipe.id)}"
            class="rounded-full p-1.5 transition-colors ${
              saved
                ? "text-accent-green-dark"
                : "text-on-surface-variant hover:bg-surface-container hover:text-primary"
            }">
            ${icon(saved ? "bookmark_added" : "bookmark", { fill: saved, className: "text-[18px]" })}
          </button>
          ${
            showDelete
              ? `<button type="button" aria-label="Delete recipe" title="Delete recipe"
                  data-delete-recipe="${escapeHtml(recipe.id)}"
                  class="rounded-full p-1.5 text-on-surface-variant transition-colors hover:bg-error/10 hover:text-error">
                  ${icon("delete", { className: "text-[18px]" })}
                </button>`
              : ""
          }
        </div>
      </div>
    </article>`;
}

const NAV_LINKS = [
  { to: "#/", label: "Home", icon: "kitchen", end: true },
  { to: "#/community", label: "Community", icon: "groups" },
  { to: "#/library", label: "Library", icon: "menu_book" },
  { to: "#/saved", label: "Saved", icon: "bookmarks" },
  { to: "#/leaderboard", label: "Leaderboard", icon: "trophy" },
];

function isActive(hash, link) {
  const path = hash.split("?")[0] || "#/";
  if (link.end) return path === "#/" || path === "#";
  return path === link.to || path.startsWith(link.to + "/");
}

export function renderNav(hash) {
  const { currentUser, unreadCount, isLoggedIn } = store.getState();
  const desktopLinks = NAV_LINKS.map((link) => {
    const active = isActive(hash, link);
    return `<a href="${link.to}" class="${
      active
        ? "border-b-2 border-primary pb-0.5 font-bold text-primary"
        : "rounded-lg px-1 text-on-surface-variant transition-colors hover:text-primary"
    }">${link.label}</a>`;
  }).join("");

  const mobileLinks = NAV_LINKS.map((link) => {
    const active = isActive(hash, link);
    return `<a href="${link.to}" class="flex flex-col items-center gap-0.5 px-2 text-[11px] ${
      active ? "font-bold text-primary" : "text-on-surface-variant"
    }">${icon(link.icon, { fill: active, className: "text-[22px]" })}${link.label}</a>`;
  }).join("");

  const profileOrLogin = isLoggedIn && currentUser
    ? `<a href="#/profile" aria-label="Your profile">${avatarHtml(currentUser)}</a>`
    : `<button type="button" data-nav="#/login" class="rounded-lg border border-outline-variant/60 px-3 py-1.5 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container">Log in</button>`;

  return `
    <header class="glass-nav sticky top-0 z-50 px-4 py-3 shadow-sm md:px-12">
      <div class="mx-auto flex w-full max-w-7xl items-center justify-between">
        <a href="#/" aria-label="KitchenBoard" class="flex shrink-0 items-center">
          <img src="${LOGO}" alt="KitchenBoard" class="h-10 w-auto object-contain md:h-12" />
        </a>
        <nav class="hidden items-center gap-6 md:flex">${desktopLinks}</nav>
        <div class="flex items-center gap-2 md:gap-3">
          <button type="button" aria-label="Notifications" data-require-auth data-nav="#/notifications"
            class="relative rounded-full p-2 text-on-surface-variant transition-colors hover:bg-surface-variant/40">
            ${icon("notifications")}
            ${
              isLoggedIn && unreadCount > 0
                ? `<span class="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-error text-[10px] font-bold text-white">${unreadCount}</span>`
                : ""
            }
          </button>
          <button type="button" data-require-auth data-nav="#/commit"
            class="hidden transform rounded-lg bg-accent-green px-4 py-2 text-sm font-semibold text-white shadow-md transition-all hover:-translate-y-0.5 hover:shadow-lg active:scale-95 sm:block">
            Add Recipe
          </button>
          ${profileOrLogin}
        </div>
      </div>
    </header>

    <button type="button" aria-label="Add a new recipe" data-require-auth data-nav="#/commit"
      class="fixed right-5 bottom-20 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-accent-green text-white shadow-xl transition-transform active:scale-90 sm:hidden">
      ${icon("add", { className: "text-3xl" })}
    </button>

    <nav class="glass-nav fixed right-0 bottom-0 left-0 z-40 flex justify-around border-t border-outline-variant/30 py-2 md:hidden">
      ${mobileLinks}
    </nav>`;
}

export function renderFooter() {
  return `
    <footer class="mt-16 border-t border-outline-variant/40 bg-surface-container-highest pb-20 text-sm text-on-surface-variant md:pb-0">
      <div class="mx-auto flex w-full max-w-7xl flex-col items-center justify-between gap-4 px-6 py-6 md:flex-row md:px-12">
        <p class="opacity-80">© 2026 KitchenBoard — Crafted with morning optimism.</p>
        <div class="flex items-center gap-6">
          <span class="cursor-pointer opacity-80 transition-opacity hover:opacity-100">About</span>
          <span class="cursor-pointer opacity-80 transition-opacity hover:opacity-100">Privacy</span>
          <span class="cursor-pointer opacity-80 transition-opacity hover:opacity-100">Kitchen Rules</span>
        </div>
        <img src="${LOGO}" alt="KitchenBoard" class="h-10 w-auto object-contain opacity-90" />
      </div>
    </footer>`;
}

export { LOGO };
