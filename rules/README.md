# KitchenBoard (vanilla HTML / CSS / JS)

A standalone port of the React KitchenBoard app — same fridge aesthetic, mock data, auth, and features. No build step.

## How to run

From the **repo root** (not from inside `rules/`):

```bash
npx serve rules
```

Or from inside `rules/`:

```bash
npx serve .
```

Then open the URL it prints (usually `http://localhost:3000`).

You can also open `rules/index.html` with **Live Server** in VS Code / Cursor.

> ES modules need HTTP — opening `index.html` via `file://` will not work.
>
> If you run `npx serve rules` while already inside `rules/`, serve looks for a nested `rules/rules` folder and every request returns **404**.

## Routes (hash SPA)

| Hash | Screen |
|------|--------|
| `#/` | Home (fridge) |
| `#/community` | Community feed |
| `#/library` | Recipe library |
| `#/recipe/:id` | Recipe detail |
| `#/commit` | Add Recipe |
| `#/commit?fork=:id` | Make it my way |
| `#/saved` | Cookbook shelves |
| `#/leaderboard` | Top chefs |
| `#/notifications` | Notifications (login) |
| `#/profile` | Profile + logout |
| `#/login` | Mock login |

## Login

Pick a mock chef (any password). Alex Morgan is admin and can approve/reject pending recipes.

State persists in `localStorage` (`kitchenboard-state-v5`, `kitchenboard-auth-v1`) — same keys as the React app, so they can share data in the same browser origin if you point both at the same host carefully. Prefer separate Live Server ports to avoid confusion.
