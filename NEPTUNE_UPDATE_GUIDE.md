# Neptune: Big Update Guide for AI Assistants

> Read this file fully before writing any code. It describes the existing app, the goal of the update, the architecture decisions already made, and the rules to follow. If something here conflicts with what you see in the codebase, trust the codebase and tell the developer about the mismatch.

---

## 1. What Neptune is

Neptune (formerly **DevLaunch**, then **RepOrbit**) is an AI-powered GitHub repository analyzer. A user enters a repo and gets a dashboard with:

- Total overview of the repo
- Project score
- What-to-improve suggestions
- AI summary
- AI chat about the repo
- README generation

**Stack:** Next.js + TypeScript, Gemini API, deployed on Vercel.
**Existing live version:** devlaunchh.vercel.app (old name, will be rebranded to Neptune).

### Existing behavior that MUST be preserved

- **Anonymous scanning works.** Users can analyze any public repo without signing in.
- **Free-tier fallback.** If the Gemini API key hits its free-tier limit, users can still analyze any repo (the app degrades gracefully instead of failing). Do not break this path. Any new feature that depends on AI must handle quota exhaustion the same way.

---

## 2. Goal of this update

Turn Neptune from a single-page repo analyzer into a larger platform where users have identity, history, and social/shareable features. Everything below builds on **knowing who the user is and what they have scanned**, so Phase 1 (auth + database + scan history) comes first.

---

## 3. Roadmap (proposed phase order)

> The feature list comes from the developer's roadmap. The phase grouping below is a proposed order based on dependencies. Confirm with the developer before reordering.

### Phase 1: Foundation (start here)
- GitHub authentication (Auth.js / NextAuth v5, GitHub provider)
- Database (MongoDB Atlas + Mongoose)
- User profiles (basic: username, avatar)
- Scan history (every analysis saved for signed-in users)
- Anonymous scanning stays fully functional

### Phase 2: Using the history
- Repo comparison
- Share cards (shareable image/page for a scan result)
- Architecture evolution (how a repo's structure and score change across scans)

### Phase 3: Reach and engagement
- Private repo scanning (opt-in, extra OAuth scope)
- Leaderboards
- Technology radar
- Cinematic intro

---

## 4. Architecture decisions (already made)

| Area | Decision | Reason |
|---|---|---|
| Auth | Auth.js (NextAuth v5) with GitHub provider | Standard for Next.js, simple GitHub OAuth |
| Initial OAuth scope | `read:user` only | Low-friction sign-in; users are not scared off |
| Private repos | Separate opt-in later with the `repo` scope | Do not request `repo` scope at initial sign-in |
| Database | MongoDB (Atlas free tier, M0) | Developer's choice; flexible documents suit AI output that varies in shape |
| ODM | Mongoose | Typed models, validation, familiar from MERN work |
| Sessions | Auth.js JWT strategy; upsert the `User` document in the `signIn`/`jwt` callback | Keeps auth simple without needing a database adapter |
| Saving scans | Only for signed-in users | Keeps anonymous flow simple |

### MongoDB connection (important on Vercel)

Next.js on Vercel runs serverless, so a naive connection per request will exhaust Atlas connections. Always use a **cached connection helper**:

```ts
// lib/mongodb.ts
import mongoose from "mongoose";

const MONGODB_URI = process.env.MONGODB_URI!;
if (!MONGODB_URI) throw new Error("Missing MONGODB_URI");

type Cache = { conn: typeof mongoose | null; promise: Promise<typeof mongoose> | null };
const globalWithMongoose = global as typeof globalThis & { mongooseCache?: Cache };
const cache: Cache = (globalWithMongoose.mongooseCache ??= { conn: null, promise: null });

export async function connectDB() {
  if (cache.conn) return cache.conn;
  cache.promise ??= mongoose.connect(MONGODB_URI, { bufferCommands: false });
  cache.conn = await cache.promise;
  return cache.conn;
}
```

Call `await connectDB()` at the start of every route handler or server action that touches the database.

**Atlas network access:** Vercel uses dynamic IPs, so allow access from anywhere (`0.0.0.0/0`) in Atlas Network Access, or use the Vercel + MongoDB Atlas integration. Protect the database with a strong user password and never expose the connection string to the client.

### Starting models

```ts
// models/User.ts
import { Schema, model, models } from "mongoose";

const UserSchema = new Schema(
  {
    githubId: { type: String, required: true, unique: true },
    username: { type: String, required: true, unique: true },
    avatarUrl: { type: String },
  },
  { timestamps: true }
);

export const User = models.User || model("User", UserSchema);
```

```ts
// models/Scan.ts
import { Schema, model, models } from "mongoose";

const ScanSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    repoOwner: { type: String, required: true },
    repoName: { type: String, required: true },
    score: { type: Number, required: true },
    summary: { type: String, required: true },
    improvements: { type: Schema.Types.Mixed },
    metrics: { type: Schema.Types.Mixed },
  },
  { timestamps: true }
);

ScanSchema.index({ userId: 1, createdAt: -1 });
ScanSchema.index({ repoOwner: 1, repoName: 1, createdAt: -1 });

export const Scan = models.Scan || model("Scan", ScanSchema);
```

The `{ repoOwner, repoName, createdAt }` index exists so that comparison and architecture evolution can cheaply query every scan of the same repo over time. Keep it.

`improvements` and `metrics` use `Mixed` so they can hold whatever structure the analyzer already returns. Once the real shape is confirmed, replace `Mixed` with explicit sub-schemas or typed interfaces. Always type them on the TypeScript side even if Mongoose stores them loosely.

---

## 5. Implementation rules

### General
1. **Work one phase at a time**, and within a phase one small step at a time. Do not scaffold future phases early.
2. **TypeScript strictly.** No `any` unless unavoidable, and comment why.
3. **Do not rewrite working code** just to restyle it. Make focused changes and explain them.
4. **Match the existing code style, folder structure and naming** found in the repo.
5. **Ask before big decisions** (new dependency, schema change, moving files). Small obvious choices can be made without asking.
6. **Confirm the router type.** Check whether the project uses the App Router or Pages Router and write code for that one. Do not assume.

### Security
- Never commit secrets. All keys go in `.env.local` and Vercel env vars, and `.env.example` documents the names without values.
- Required env vars (expected): `AUTH_SECRET`, `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET`, `MONGODB_URI`, plus the existing Gemini key.
- Validate and sanitize the `owner/repo` input on every API route.
- Check the session server-side before any route that reads or writes user data. Never trust the client.
- Users may only read their own scan history. Always filter queries by the session's user id.
- Never pass raw request bodies or query objects directly into Mongoose queries (NoSQL injection). Validate types first, for example with Zod, and only use explicitly picked fields.
- Never log access tokens.

### AI / Gemini
- Keep all Gemini calls server-side.
- Every AI call must handle quota/rate-limit errors and fall back to the existing free-tier behavior. Do not show a raw error to the user.
- Store AI output as structured JSON where possible (`improvements`, `metrics`) so later features (comparison, evolution, share cards) can read it without re-parsing text.

### GitHub API
- Use the signed-in user's token for authenticated requests when available (higher rate limit), and fall back to unauthenticated or server-token requests for anonymous users.
- Handle GitHub rate limits and 404s (repo not found or private) with clear user-facing messages.
- Private repo access must stay opt-in and clearly explained to the user before the extra scope is requested.

### UX
- Signing in is optional. Show a clear but non-blocking prompt like "Sign in to save your scan history".
- Loading, empty, and error states are required for every new view.
- Keep the app responsive and mobile-friendly.

---

## 6. Phase 1 task breakdown

Work through these in order and check each off before moving on.

1. [ ] Rename branding to Neptune where needed (app name, metadata, README), without breaking existing routes.
2. [ ] Install `next-auth@beta` (Auth.js v5) and `mongoose` (plus `zod` for input validation if not already present).
3. [ ] Create a GitHub OAuth App (callback: `/api/auth/callback/github`) for local dev and one for production.
4. [ ] Add `auth.ts` config and the route handler. Scope: `read:user` only. Use the JWT session strategy.
5. [ ] Create the MongoDB Atlas cluster (free M0), a database user, and network access. Add `MONGODB_URI` to `.env.local` and Vercel.
6. [ ] Add `lib/mongodb.ts` (cached connection) and the `User` and `Scan` models above.
7. [ ] Upsert the `User` on sign-in (by `githubId`) and put the user's database id on the session/JWT so API routes can use it.
8. [ ] Add sign-in / sign-out UI and show avatar and username in the header.
9. [ ] On a successful scan by a signed-in user, save a `Scan` document.
10. [ ] Build a **Scan History** page listing the user's past scans (repo, score, date), with a detail view that reopens a saved result without re-calling Gemini.
11. [ ] Build a basic **Profile** page (username, avatar, scan count, recent scans).
12. [ ] Test: anonymous scan, signed-in scan, free-tier-exhausted fallback, signed-out access to history (must be blocked), and one user trying to read another user's scan (must be blocked).

**Definition of done for Phase 1:** a user can sign in with GitHub, scan a repo, see it in their history, reopen it later, and everything that worked anonymously before still works.

---

## 7. How to respond when helping with this project

- Give complete, copy-pasteable files with the file path stated above each code block.
- Explain what changed and why, briefly.
- Flag anything that may break existing behavior, especially the anonymous flow and the free-tier fallback.
- If a requirement is unclear, ask one focused question instead of guessing.
- Do not add features that are not in the current phase.

---

## 8. Open questions (to confirm with the developer)

- App Router or Pages Router?
- Final phase grouping for Phases 2 and 3.
- Exact format of the existing `improvements` and `metrics` data returned by the analyzer (so the models match what the app already produces).