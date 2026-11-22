/**
 * One-shot seed script: loads .env.local and inserts mock data if empty.
 * Usage: npx tsx scripts/seed-db.mts
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { MongoClient } from "mongodb";
import {
  mockNotifications,
  mockRecipes,
  mockUsers,
} from "../src/data/mockData.ts";

function loadEnvLocal() {
  try {
    const raw = readFileSync(resolve(process.cwd(), ".env.local"), "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq);
      let val = trimmed.slice(eq + 1);
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) process.env[key] = val;
    }
  } catch {
    // ignore
  }
}

loadEnvLocal();

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error("Missing MONGODB_URI — run: npx vercel env pull .env.local");
  process.exit(1);
}

const client = new MongoClient(uri);
await client.connect();
const db = client.db("kitchenboard");

const count = await db.collection("recipes").countDocuments();
if (count > 0) {
  console.log(`Already seeded (${count} recipes). Pass --force to replace.`);
  if (!process.argv.includes("--force")) {
    await client.close();
    process.exit(0);
  }
  await Promise.all([
    db.collection("recipes").deleteMany({}),
    db.collection("users").deleteMany({}),
    db.collection("notifications").deleteMany({}),
    db.collection("votes").deleteMany({}),
    db.collection("saves").deleteMany({}),
  ]);
}

await db.collection("recipes").insertMany(mockRecipes.map((r) => ({ ...r })));
await db.collection("users").insertMany(mockUsers.map((u) => ({ ...u })));
await db.collection("notifications").insertMany(
  mockNotifications.map((n) => ({ ...n, userId: "u-you" })),
);
const defaultSaves = [
  "r-salmon",
  "r-kottu",
  "r-pancakes",
  "r-kiribath",
  "r-sourdough",
];
await db.collection("saves").insertMany(
  defaultSaves.map((recipeId) => ({
    userId: "u-you",
    recipeId,
    createdAt: new Date().toISOString(),
  })),
);

await db.collection("recipes").createIndexes([
  { key: { status: 1, createdAt: -1 } },
  { key: { authorId: 1 } },
  { key: { parentRecipeId: 1 } },
  { key: { id: 1 }, unique: true },
]);
await db
  .collection("votes")
  .createIndex({ userId: 1, recipeId: 1 }, { unique: true });
await db
  .collection("saves")
  .createIndex({ userId: 1, recipeId: 1 }, { unique: true });

console.log(
  `Seeded ${mockRecipes.length} recipes, ${mockUsers.length} users, ${mockNotifications.length} notifications.`,
);
await client.close();
