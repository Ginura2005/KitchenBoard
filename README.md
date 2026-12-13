# KitchenBoard

A recipe board that looks like a fridge door. Recipes are sticky notes, anyone can make their own version of one, and the community votes on what stays near the top.

It started as a team project for a 2-hour vibe-coding workshop. After the workshop I kept going and replaced the mock backend with a real one.

## What's interesting

- **Recipes branch like code.** "Make it my way" creates a new recipe with a `parentRecipeId`, a version number and a short change note. The parent's `forkCount` goes up, so you can see which recipes people actually build on.
- **Nothing goes live without review.** New recipes and versions are saved as `pending`. An admin approves or rejects them, and the author gets a notification either way. Admins are set with the `ADMIN_EMAILS` env var, not in code.
- **Daily credits instead of hard bans.** Members get 20 credits a day. Posting a recipe costs 2 and uploading a photo costs 1. Credits reset at midnight UTC. On top of that, every API route has an Upstash sliding-window rate limit.
- **Photos are cleaned on the server.** The client resizes images first. The server then checks the real file type from its bytes (not the extension), re-encodes it to WebP with `sharp`, removes metadata, caps the size and stores it in Vercel Blob. Recipes can only point at image URLs on the allowed blob hosts.
- **It still works when the API is down.** If the recipe fetch fails, the app falls back to the bundled sample data and shows an offline banner with a retry button.
- **Votes and saves are one per user.** This is enforced with unique MongoDB indexes on `(userId, recipeId)`, not only in the UI.

## Features

- Browse the fridge, the library and the community feed without signing in
- Sign in with Google (through Clerk)
- Pin a new recipe with ingredients, steps, cuisine, tags and a photo
- Make your own version of an existing recipe
- Upvote / downvote and save recipes
- Search across title, description, ingredients and tags (every word in the query has to match)
- Leaderboard by reputation, profiles with badges
- Notifications when your recipe is approved or rejected
- Admin approval queue
- Admin newsletter page: write, schedule and send email digests through Resend. A monthly cron builds a digest automatically.
- Sample data with Sri Lankan dishes mixed in with other cuisines
- A vanilla HTML/CSS/JS version of the app in `rules/` (the workshop version, no build step)

## Stack

| Part | Choice |
|------|--------|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, React Router |
| API | Vercel serverless functions (`api/`) |
| Database | MongoDB |
| Auth | Clerk (Google sign-in) |
| Images | Vercel Blob, `sharp`, `file-type` |
| Rate limiting | Upstash Redis + `@upstash/ratelimit` |
| Email | Resend |

## Running locally

You need a recent Node version and accounts for MongoDB, Clerk, Vercel Blob, Upstash and Resend. The last three are optional: rate limiting fails open without Upstash, and email and uploads just return "not configured".

```bash
npm install
cp .env.example .env.local   # then fill it in
npm run dev:full             # runs the frontend and the api/ functions through `vercel dev`
```

`npm run dev` starts only the Vite frontend. Without the API it will show the offline banner and the sample recipes.

Environment variables (see `.env.example`):

- `MONGODB_URI` (must be `mongodb+srv://` or use `tls=true`)
- `CLERK_SECRET_KEY`, `VITE_CLERK_PUBLISHABLE_KEY`, `CLERK_AUTHORIZED_PARTIES`
- `ADMIN_EMAILS` (comma-separated)
- `BLOB_READ_WRITE_TOKEN`, `BLOB_STORE_HOST`
- `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` (or the `KV_REST_API_*` names)
- `RESEND_API_KEY`, `EMAIL_FROM`, `APP_URL`
- `CRON_SECRET`, `CORS_ORIGINS`

To fill an empty database with the sample recipes:

```bash
npm run seed
```

Other scripts: `npm run build`, `npm run lint`, `npm run preview`.

### Vanilla version

```bash
npx serve rules
```

Or open `rules/index.html` in a browser. It uses mock data and `localStorage`.

## Project structure

```
api/          Serverless routes: recipes, votes, saves, upload, users, me, notifications, newsletter, seed
api/_lib/     Auth (Clerk), Mongo client + indexes, rate limits, image pipeline, email
src/          React app: pages, components, RecipeContext, API client, sample data
rules/        Vanilla HTML/CSS/JS version of the app
prompts/      The step-by-step prompts used in the workshop
scripts/      Database seed script
```

## Status

Working and deployed on Vercel, but still a side project. The sample users and recipes in `src/data/mockData.ts` are made up. There are no automated tests yet.

## Credits

The original scaffold and reference docs came from teammates Samoda Wijesooriya (samodawijesooriya) and ChathurK.

## License

No license yet. Ask before reusing anything beyond learning from it.
