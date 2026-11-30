# Neptune: Phases and Detailed Explanation

> Companion to `NEPTUNE_UPDATE_GUIDE.md` and `NEPTUNE_DASHBOARD_SPEC.md`. This replaces the earlier phase grouping in the guide. The order is proposed from technical dependencies; confirm with the developer before reordering.

---

## The product in one paragraph

Neptune is a **developer platform**. Developers sign in with their GitHub account, scan their repositories to get a full analysis (project score, overview, AI insights, what to improve), compare repos and GitHub projects, climb a leaderboard, and get a shareable GitHub profile ranking card. After sign-in they land on a **social-style dashboard** where developers post shareable images and achievements, react to each other's work, and see weekly rankings. Scanning is one feature of the platform, not the whole product.

**Fixed rules for every phase**
- Anonymous scanning of public repos keeps working.
- The free-tier AI fallback keeps working (never show a raw quota error).
- Stack: Next.js + TypeScript, Gemini API, MongoDB Atlas + Mongoose, Auth.js (GitHub), Vercel.
- Identity: white planet on solid dark green (`#0C8F4C`), Apple-like system font, no copying of any sample app.

**Dependency map**

```
Phase 1 (auth, DB, scans)
   -> Phase 2 (dashboard shell, shareable images)
        -> Phase 3 (social feed)
        -> Phase 4 (comparison)
             -> Phase 5 (ranking and leaderboard)
                  -> Phase 6 (extras and polish)
```

---

## Phase 1: Foundation

**Goal:** Give Neptune identity and memory. A developer can sign in with GitHub, scan a repo, and find that scan again later.

**Why first:** Every other feature (feed, comparison, ranking, leaderboard) needs to know who the user is and what they have scanned.

**Scope**
- Rebrand to Neptune (name, metadata, README, logo and favicon files).
- GitHub sign-in with Auth.js v5, `read:user` scope only, JWT sessions.
- MongoDB Atlas (free M0) with a cached `connectDB()` helper for serverless.
- `User` and `Scan` Mongoose models, with the `{ repoOwner, repoName, createdAt }` index.
- Upsert the user on sign-in; put the database id on the session.
- Save a `Scan` for signed-in users after each analysis.
- Scan History page and a basic Profile page (avatar, username, scan count, recent scans).
- Reopen a saved scan without calling Gemini again.

**Technical notes**
- Never request the `repo` scope here. Private repos come in Phase 6.
- Check the session server-side on every route that reads or writes user data; filter queries by the session's user id.
- Validate all `owner/repo` input before it reaches Mongoose (NoSQL injection).

**Done when:** a user can sign in, scan, see the scan in history, reopen it later, and everything that worked anonymously before still works. Signed-out access to history and cross-user reads are blocked.

---

## Phase 2: Dashboard shell and shareable images

**Goal:** Build the home the user lands on after sign-in, and the machine that turns results into shareable images.

**Why second:** The feed (Phase 3) needs a place to live and images to post. Building the shell and image generation first lets you test both with real scan data before adding social features.

**Scope**
- Dashboard page at the post-sign-in route, three-column layout from the approved design: left nav, center feed area, right rail.
- Left sidebar: Home, Scan, Compare, Leaderboard, Notifications, Profile, "Scan a repo" button, user block with streak.
- Right rail widgets: scan streak card (week row, points), weekly leaderboard card (placeholder data until Phase 5), "scanning now" row.
- Streak logic: `streakCount`, `bestStreak`, `lastActiveDate`, `points` on `User`, updated server-side when a scan is saved.
- Shareable image generation with `next/og` (or `satori`): square 1080x1080 and wide 1200x630, Neptune identity.
- Public card page `/card/[id]` with OpenGraph metadata so links unfurl.
- First card type: **scan result card**.
- Responsive behavior: single column and bottom tab bar on mobile (needs the mobile design, see open questions).
- Landing page for signed-out visitors (use the landing page paragraph).

**Technical notes**
- Cards render server-side so they look identical everywhere.
- Define what counts as streak "activity" before coding (proposed: one saved scan per day).
- Cards must read scores from stored server records, never from client input.

**Done when:** a signed-in user lands on the dashboard, sees a working streak, and can download or link a scan result card that unfurls correctly outside Neptune.

---

## Phase 3: Social feed

**Goal:** Turn the dashboard into a place where developers share and react.

**Why third:** It depends on the dashboard shell and shareable images from Phase 2.

**Scope**
- **Models:** `Post`, `Like`, `Comment`, `Follow`, `Achievement`, `Notification` (unique compound indexes on likes and follows).
- Composer: attach a Neptune card (scan result for now) with an optional caption, or post text.
- Feed tabs: **Global**, **Following**, **Showcases** (card posts only), with search and refresh.
- Post card: header (avatar, username, GitHub-verified mark, time, streak), large card image, like, comment, share (copy link, download image).
- Infinite scroll with skeleton loaders; empty and error states.
- Follow and unfollow; public profile pages show a user's posts.
- Achievements: first scan, 7-day streak, score above 90, and a few more (final list to be decided). Earning one can auto-create an achievement post that the user may share.
- Notifications: likes, comments, new followers, achievements earned. Notifications page and unread badge in the sidebar.

**Technical notes**
- Posting requires a real scan owned by that user; the server reads scores from the stored scan.
- Rate-limit posting, liking and commenting; sanitize all text.
- Posts from private repos must never become public without explicit confirmation.
- Indexes: `Post` on `{ createdAt: -1 }` and `{ userId: 1, createdAt: -1 }`.

**Done when:** users can post a card, see it in Global and Following feeds, like and comment, follow others, and receive notifications. Users can delete their own posts and comments.

---

## Phase 4: Comparison

**Goal:** Let developers put two repos or two projects side by side.

**Why fourth:** It needs saved, structured scan data (Phase 1) and the card and post machinery (Phases 2 and 3) to be shareable.

**Scope**
- **Repo comparison:** pick two repos (own or any public one), run or reuse scans, show a side-by-side view: score, metrics, strengths, improvements, and a clear winner per category.
- **GitHub project comparison:** compare projects at a higher level (activity, languages, structure, documentation, tests), using the same scoring model.
- Comparison page with loading, error and "repo not found" states.
- **Comparison card** (shareable image) and a new post type in the feed.
- Save comparisons to the user's history.

**Technical notes**
- Reuse the latest saved scan when it is recent, to save Gemini quota and GitHub rate limit; offer a "rescan" option.
- Normalize metrics so two repos are compared on the same scale.
- Make sure `improvements` and `metrics` have a consistent typed shape (replace `Mixed` with explicit schemas at this point).
- Add a `Comparison` model: `userId`, two repo refs, the two scan ids, result summary, `createdAt`.

**Done when:** a user can compare two repos, see a fair side-by-side result, and share it as a card and a feed post.

---

## Phase 5: Ranking and leaderboard

**Goal:** Give every developer a rank, a profile ranking card, and a competitive weekly board.

**Why fifth:** A leaderboard only means something once there are users, scans and a stable scoring model. Ranking also builds on the comparison metrics.

**Scope**
- **Developer score:** define a transparent formula combining repo scores, consistency (streak), activity and community engagement. Document it in the app so people trust it.
- **Profile ranking card:** avatar, username, rank, overall score, top languages, key stats; shareable image, README-embeddable image URL, and a feed post type.
- **Leaderboard page:** Global (all time) and Weekly, with filters (for example by language), pagination, and "your position" pinned.
- **Weekly reset:** a scheduled job (Vercel Cron) that closes the week, stores the final standings, awards a weekly achievement to the top developers, and starts a new week.
- Dashboard right rail now shows real weekly data and the live countdown.
- Anti-abuse: do not let users inflate rank by scanning the same repo repeatedly or scanning repos they do not own (decide the rules, see open questions).

**Technical notes**
- Compute rankings server-side, cache the results, and recompute on a schedule instead of on every request.
- Store weekly snapshots (`WeeklyStanding` model) so past weeks stay viewable.
- The profile card image must update when rank changes (short cache time).

**Done when:** every user has a rank and a shareable ranking card, the leaderboard works with weekly resets, and scoring rules are visible and consistent.

---

## Phase 6: Extras and polish

**Goal:** Add depth and delight once the core platform works.

**Scope**
- **Private repo scanning:** opt-in, requests the `repo` scope only when the user asks, with a clear explanation. Private scans are never shared publicly unless the owner confirms.
- **Architecture evolution:** show how a repo's structure and score change across scans over time (uses the `{ repoOwner, repoName, createdAt }` index).
- **Technology radar:** visual overview of the languages, frameworks and tools a developer uses.
- **Cinematic intro:** a short animated intro on the landing page using the planet and orbit motif.
- **Mobile polish, accessibility pass, performance pass, SEO and analytics.**
- Optional: README generation as a smaller tool inside the Scan flow (no longer the focus of the product).

**Done when:** private scanning is safe and opt-in, the extras work with real data, and the app passes basic accessibility and performance checks.

---

## Open questions (decide before building)

1. What exactly counts as streak "activity"? (Proposed: one saved scan per day.)
2. Can users post text only, or only posts that attach a Neptune card?
3. Default post visibility: everyone or followers only?
4. Final list of first achievements.
5. Developer score formula and anti-abuse rules (can users rank from repos they do not own?).
6. Does the mobile layout need its own design before Phase 2?
7. App Router or Pages Router?
8. Exact shape of the existing `improvements` and `metrics` data, so the models match what the analyzer produces.