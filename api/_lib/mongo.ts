import { MongoClient, type Db } from "mongodb";

const uri = process.env.MONGODB_URI;

declare global {
  // eslint-disable-next-line no-var
  var _mongoClientPromise: Promise<MongoClient> | undefined;
  // eslint-disable-next-line no-var
  var _mongoIndexesReady: Promise<void> | undefined;
}

function assertSecureUri(connectionUri: string): void {
  const lower = connectionUri.toLowerCase();
  if (lower.startsWith("mongodb+srv://")) return;
  if (lower.startsWith("mongodb://") && /[?&]tls=true\b/i.test(connectionUri))
    return;
  throw new Error(
    "MONGODB_URI must use mongodb+srv:// or mongodb:// with tls=true",
  );
}

function getClientPromise(): Promise<MongoClient> {
  if (!uri) {
    throw new Error("Missing MONGODB_URI environment variable");
  }
  assertSecureUri(uri);
  if (!global._mongoClientPromise) {
    const client = new MongoClient(uri, {
      maxIdleTimeMS: 10_000,
      serverSelectionTimeoutMS: 8_000,
      connectTimeoutMS: 8_000,
    });
    global._mongoClientPromise = client.connect();
  }
  return global._mongoClientPromise;
}

export async function getDb(name = "kitchenboard"): Promise<Db> {
  const client = await getClientPromise();
  const db = client.db(name);
  if (!global._mongoIndexesReady) {
    global._mongoIndexesReady = ensureIndexes(db).catch((err) => {
      global._mongoIndexesReady = undefined;
      throw err;
    });
  }
  await global._mongoIndexesReady;
  return db;
}

export async function ensureIndexes(db: Db): Promise<void> {
  await Promise.all([
    db.collection("recipes").createIndexes([
      { key: { status: 1, createdAt: -1 } },
      { key: { authorId: 1 } },
      { key: { parentRecipeId: 1 } },
      { key: { id: 1 }, unique: true },
    ]),
    db.collection("votes").createIndexes([
      { key: { userId: 1, recipeId: 1 }, unique: true },
      { key: { recipeId: 1 } },
    ]),
    db.collection("saves").createIndexes([
      { key: { userId: 1, recipeId: 1 }, unique: true },
      { key: { recipeId: 1 } },
    ]),
    db.collection("users").createIndexes([
      { key: { id: 1 }, unique: true },
      { key: { email: 1 } },
    ]),
    db.collection("notifications").createIndexes([
      { key: { id: 1 }, unique: true },
      { key: { userId: 1, _id: -1 } },
    ]),
    db.collection("newsletters").createIndexes([
      { key: { id: 1 }, unique: true },
      { key: { status: 1, scheduledFor: 1 } },
      { key: { updatedAt: -1 } },
    ]),
    db.collection("newsletter_subscribers").createIndexes([
      { key: { email: 1 }, unique: true },
      { key: { status: 1 } },
    ]),
  ]);
}
