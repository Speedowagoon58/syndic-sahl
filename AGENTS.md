<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# SyndicSahl — Project Agent Guide (`AGENTS.md`)

## Stack & Architecture
- **Framework:** Next.js 16 (App Router, Turbopack, `src/proxy.ts`), React 19, TypeScript 5, Tailwind CSS v4.
- **Auth:** Clerk (`@clerk/nextjs` v7) with bare `clerkMiddleware()` in `src/proxy.ts` and server-side checks via `src/lib/auth-server.ts`.
- **Database:** Neon Serverless Postgres (`@neondatabase/serverless`) initialized in 4 parallel dependency waves in `src/lib/neon.ts` (schema mirrored in `supabase/schema.sql`).
- **Design System:** Minimal monochrome. Colours, controls and type live once in `src/app/globals.css` (tokens `canvas`, `surface`, `subtle`, `line`, `ink`, `body`, `muted`; classes `btn`, `field`, `seg`, `choice`, `tag`, `card`, `dialog`) with shared pieces in `Brand.tsx` and `Stat.tsx`: use those, never raw palette classes. Green, amber and red (`good`, `warn`, `bad`) only mean paid, partly paid / waiting, and late / error. Lines and space instead of boxes, no text under 12px, no uppercase labels. FR / AR / EN with full RTL, dark mode (`.paper` sheets stay light), zero external animation libraries.

## Non-Negotiable Security & Business Rules
1. **Founder-Controlled Private Access:** Uninvited visitors cannot create buildings (`403 access_required`) or inherit legacy unowned buildings (`claimUnownedLegacyBuildingsIfNeeded` is restricted strictly to `isFounderIdentity`).
2. **Strict 90-Day Trial & Paywall:** `FREE_LOT_LIMIT = 0` (`TRIAL_DAYS = 90`, configurable 1–365d per invite from `/admin`) — no permanent free-tier bypass. Expired buildings return HTTP `402 subscription_expired` on all mutating APIs via `assertBuildingWritable`.
3. **Upload & Error Hygiene:** Only raster base64 image data URLs (`jpeg`, `jpg`, `png`, `webp`, `avif`) under 1.5 MB are accepted (`src/lib/security.ts`, blocking `image/svg+xml`). Never return raw SQL/database error strings in 500 responses.
4. **Bilingual Parity:** `fr` and `ar` translation dictionaries in `src/lib/i18n.ts` must remain 100% key-symmetrical (verified by `npm test`).

## Installed GitHub Agent Skills (`.agents/skills/`)
- `neon-postgres` (`neondatabase/agent-skills`)
- `clerk-nextjs-patterns`, `clerk-setup` (`clerk/skills`)
- `web-design-guidelines` (`vercel-labs/agent-skills`)
- `next-performance`, `next-bundle-optimizer` (`vercel/next.js`)

## Verification Commands
```bash
npm test && npm run typecheck && npm run lint && npm run build
```
