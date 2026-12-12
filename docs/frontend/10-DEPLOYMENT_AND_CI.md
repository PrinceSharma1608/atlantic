# 10 · Deployment and CI

Hosting is undecided and a free option is preferred. The BFF design keeps the frontend host-agnostic.

## Options
| Option | Pros | Cons |
|---|---|---|
| **College server / VPS** (Docker, Nginx) | Same network as the current portal; no sleep; data stays in-house; frontend and API can share a parent domain | Needs the college IT/backend dev to manage |
| **Vercel (free)** for the frontend | Best Next.js support, previews per PR, CDN | Free tier terms are for non-commercial use (acceptable for a college project, confirm with college); serverless function limits for BFF routes |
| **Cloudflare Pages / Workers** | Generous free tier, CDN | Next.js feature support needs care (`@opennextjs/cloudflare`) |
| **Render / Railway / Fly free tiers** | Can host a Node container | Cold starts or limits; fine for staging only |

Recommendation: **staging on Vercel free (previews on every PR)**, **production on the college server in Docker** if available; otherwise Vercel. Decide with the backend dev; the only coupling is `BACKEND_URL` and the allowed origin.

## Docker (for college/VPS)
- Multi-stage build: `pnpm install --frozen-lockfile` → `next build` (`output: "standalone"`) → slim runtime image running `node server.js` as a non-root user.
- Nginx in front: TLS, gzip/brotli, `Cache-Control: public, max-age=31536000, immutable` for `/_next/static/*`, HTTP/2, request body limit 2 MB, basic rate limiting on `/api/auth/*`.
- Health route: `GET /api/health` returns `{ ok: true }` (no backend call).

## Environments and secrets
| Variable | Where |
|---|---|
| `BACKEND_URL` | server env only |
| `SESSION_COOKIE_NAME` | server env |
| `NEXT_PUBLIC_*` | build-time, non-secret |
| `SENTRY_*` | server/build |
Never commit `.env*`.

## CI (GitHub Actions) — `.github/workflows/frontend.yml`
Triggers: PRs and pushes touching `frontend/**`.
Jobs:
1. **install-lint-type**: pnpm cache, `pnpm lint`, `pnpm typecheck`.
2. **test**: `pnpm test` (Vitest) with coverage artifact.
3. **build**: `pnpm build` with `NEXT_PUBLIC_USE_MOCKS=true`.
4. **e2e**: Playwright against the built app with mocks; projects desktop-1280 and mobile-375 on PRs, full matrix on `main`/nightly; upload traces on failure.
5. **a11y + lighthouse** (non-blocking at first, then blocking at the targets).
6. **audit**: `pnpm audit --prod` (fail on high/critical).
Branch protection (recommended): require CI green and one review before merging into `main`; **no direct pushes to `main`**.

## Release flow
1. Work on `frontend/<feature>` branches off `frontend/main-dev` (or the agreed integration branch).
2. PR → CI → review → squash merge.
3. Staging auto-deploys from the integration branch; production deploys by tag (`frontend-vX.Y.Z`).
4. Rollback = redeploy the previous tag.

## Monitoring
Sentry (errors + web vitals), uptime check on `/api/health` and `/login` (free tier of any uptime monitor), Nginx access logs with request IDs.

## Email (backend-owned, noted for coordination)
Django mailer through free SMTP. Best deliverability to students: SMTP relay on the college domain. Otherwise Brevo or Resend free tiers. Daily caps matter for announcements: use in-app notifications for broadcasts, email only for transactional messages (passwords, OTPs).
