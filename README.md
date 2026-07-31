# KitchenBoard

Collaborative recipes on a fridge door — sticky-note cards, remixable versions, community voting, and a simple approve workflow. Built for a vibe-coding hackathon workshop.

## Features

- **Browse as guest** — explore the fridge and library without signing in
- **Mock login** — pick a chef; any password works
- **Add a recipe** — pin a new sticky note to the board
- **Make it my way** — remix / branch an existing recipe
- **Community vote & save** — upvote, save favorites, climb the leaderboard
- **Sri Lankan + mixed cuisine** — sample recipes spanning local favorites and beyond
- **Admin approve** — review pending recipes before they go live
- **Notifications & profiles** — light social polish on top of the board

## Tech stack

| Layer | Choice |
|-------|--------|
| UI | React 19 + TypeScript |
| Build | Vite |
| Styling | Tailwind CSS 4 |
| Routing | React Router |
| Optional | Vanilla HTML/CSS/JS port in `rules/` |

## Getting started

```bash
npm install
npm run dev
```

Open the URL Vite prints (usually `http://localhost:5173`).

Other scripts:

```bash
npm run build    # typecheck + production build
npm run lint     # ESLint
npm run preview  # preview the production build
```

### Vanilla port (optional)

```bash
npx serve rules
```

Or open `rules/index.html` directly in a browser.

## Mock auth

Login is **mock** for the workshop: choose a chef, enter any password. Browse works without logging in. App state persists in `localStorage`.

## Project structure

```
src/       React app (components, pages, context, mock data)
public/    Static assets
rules/     Vanilla HTML/CSS/JS mirror of the product
prompts/   Step-by-step workshop build prompts
```

## License

Hackathon / workshop project — no formal license attached. Use and remix for learning.