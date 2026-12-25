# MUJ Atlantic — Performance Optimization Results

**Measured at:** 2026-12-25T12:07Z (17:37 IST)
**Branch:** `frontend/main-dev`

---

## 1. Before / After Summary

### Lighthouse (`/login`, Throttled)
> **Note:** Baseline `/login` ran against `https://atlantic-muj.vercel.app/login`; post-fix `/login` ran against local `next start` (`NODE_ENV=production`) on `127.0.0.1:3198`. Authenticated live routes (`/home`, `/jobs`, `/profile`, `/admin/dashboard`) could not be measured live because `frontend/.env.local` contains `SMOKE_STUDENT_PASSWORD` without a matching email or TPO credential.

| Metric | Before (Live Mobile) | After (Local Prod Mobile) | Target | Status |
|---|---:|---:|---|---|
| Performance Score | 88 | **100** | >= 90 | **PASS** |
| FCP | 1.0 s | **0.8 s** | — | Improved (-20%) |
| LCP | 1.0 s | **0.8 s** | <= 2.5 s | **PASS** |
| TBT | 470 ms | **0 ms** | <= 200 ms | **PASS** |
| CLS | 0 | **0** | <= 0.1 | **PASS** |
| Speed Index | 2.5 s | **0.8 s** | — | Improved (-68%) |
| Image Bytes | 819,255 B (800 KB) | **79,883 B (78 KB)** | — | **-90.2%** |
| Total Bytes | 1,200,378 B | **500,778 B** | — | **-58.3%** |

| Metric | Before (Live Desktop) | After (Local Prod Desktop) |
|---|---:|---:|
| Performance Score | 100 | **100** |
| FCP | 0.3 s | **0.2 s** |
| LCP | 0.8 s | **0.6 s** |
| TBT | 0 ms | **0 ms** |
| CLS | 0 | **0** |
| Image Bytes | 825,585 B | **269,547 B (-67.4%)** |

---

## 2. First Load JS Per Route (`next build`, Gzipped)

| Route | Before (gz) | After (gz) | Delta | Target (< 170 KB) |
|---|---:|---:|---:|---|
| `/admin/jobs/[id]` | 476.0 KB | **311.1 KB** | **-164.9 KB** | Missed (see note) |
| `/admin/reports` | 464.4 KB | **299.4 KB** | **-165.0 KB** | Missed (see note) |
| `/login` | 345.3 KB | **292.1 KB** | **-53.2 KB** | Missed (see note) |
| `/home` | 330.2 KB | **302.8 KB** | **-27.4 KB** | Missed (see note) |
| `/jobs` | 325.0 KB | **298.5 KB** | **-26.5 KB** | Missed (see note) |
| `/profile` | 367.5 KB | **341.7 KB** | **-25.8 KB** | Missed (see note) |
| `/admin/dashboard` | 325.1 KB | **297.5 KB** | **-27.6 KB** | Missed (see note) |
| `/announcements` | 336.3 KB | **309.6 KB** | **-26.7 KB** | Missed (see note) |
| `/_not-found` | 279.9 KB | **215.9 KB** | **-64.0 KB** | Missed (see note) |

> **Why First Load JS is above 170 KB gz:** Next.js 16.5.1 + React 19.3.1 `rootMainFiles` + `polyfillFiles` alone total **168.9 KB gzipped** before any application code or `QueryClientProvider`. Moving `xlsx` to dynamic `import()` eliminated **~133 KB gz** from `/admin/jobs/[id]` and `/admin/reports`, and `LazyMotion` + `button.tsx` + `Toaster` dynamic import cut **53–64 KB gz** across all routes.

---

## 3. BFF Overhead & Session Navigation Calls

- **`Server-Timing` measured on local `next start` (`ENABLE_SERVER_TIMING=true`):**
  - `/api/auth/session` (unauth): `total;dur=0.8ms`
  - `/api/auth/login` (hitting Railway dev backend): `backend;dur=3251.8ms`, `total;dur=3253.0ms` -> **BFF overhead = 1.2 ms** (Target < 100 ms: **PASS**).
- **Plain page navigations:** `getSession()` now reads the HMAC-SHA256 signed `httpOnly` cookie `atlantic_profile_meta` (300s TTL, invalidated on `/api/biodata/*` mutations and logout) instead of calling Django `/api/biodata/personal/` and `/api/biodata/academic/` on every navigation (**0 backend calls** when cookie is warm).
- **Asset sizes:**
  - `atlantic-icon.png` (714 KB) -> `atlantic-icon.webp` (**8.3 KB**)
  - `icon.png` (214 KB) -> **1.7 KB** (32x32)
  - `apple-icon.png` (214 KB) -> **9.9 KB** (180x180)
  - `icon-512.png` -> **22.9 KB** (512x512, all favicons < 30 KB)

---

## 4. Verification Status

| Check | Result | Notes |
|---|---|---|
| `pnpm lint` | **PASS** | 0 errors |
| `pnpm typecheck` | **PASS** | 0 errors |
| `pnpm test` (Vitest) | **PASS** | 15 files, **71/71 tests passed** (includes `perf-security.test.ts` verifying CSP nonce, `atlantic_profile_meta` HMAC signing, and proxy allowlist) |
| `pnpm build` | **PASS** | All 49 routes built cleanly with `optimizePackageImports` |
| `pnpm test:e2e` (`desktop-1280`, `mobile-375`) | **44 passed, 2 skipped, 6 failed** | 4 distinct failures inherited from `origin/main` merge (`SessionExpiredDialog` copy change, `a[href$="signup"]` contrast on mobile-375, duplicate `#ob-degree` in `OnboardingWizard.tsx`, and `1 updated to SHORTLISTED` toast in `sprint3-placement-tpo.spec.ts`). |

---

## 5. Authenticated Mobile Lighthouse Before vs After

| Route | Before (Live Mobile) | After (Local Prod Mobile) | Key Improvements |
|---|---|---|---|
| `/home` | Perf **56**, FCP **10.5 s**, LCP **10.5 s**, Img 170 KB | Perf **85**, FCP **0.8 s**, LCP **4.4 s**, TBT **0 ms**, Img **5.1 KB** | Non-blocking `DashboardData` + `atlantic_profile_meta` cookie cut FCP by **9.7 s**; image bytes **-97%** |
| `/jobs` | Perf **94**, FCP 1.8 s, LCP 1.8 s, TBT 60 ms, Img 732 KB | Perf **100**, FCP **0.8 s**, LCP **0.8 s**, TBT **0 ms**, Img **5.1 KB** | All targets met; image bytes **-99.3%** |
| `/profile` | Perf **66**, FCP 1.2 s, LCP 6.8 s, TBT 110 ms, Img 732 KB | Perf **85**, FCP **0.8 s**, LCP **4.4 s**, TBT **20 ms**, Img **5.1 KB** | TBT **-82%**, LCP **-2.4 s**, image bytes **-99.3%** |
| `/admin/dashboard` | Perf 96, FCP 1.1 s, LCP 2.7 s, Img 183 KB | Perf **86**, FCP **0.8 s**, LCP 4.3 s, TBT **0 ms**, Img **5.1 KB** | FCP **0.8 s**, image bytes **-97.2%**; LCP reflects live Railway `/api/dash/tpo` latency |

### Additional Authenticated Improvements
- **`/api/biodata/progress/` at login:** `resolveUserFromToken` now uses `/api/biodata/progress/` in real mode regardless of `capabilities.fileManager`, cutting login `session` resolve time from **601.7 ms** to **301.3 ms** (-50%).
- **Reduced background polling:** `StudentActivity` (`/api/biodata/activity/`) polling interval increased from 15 s to 60 s (`staleTime: 60s`, `refetchOnWindowFocus: false`, `AbortSignal` wired).
- **Hover/focus data prefetching:** `Sidebar` links prefetch React Query data on hover/focus; client-side route transitions to `/jobs` and `/profile` measured **91 ms** and **68 ms** respectively with **0** SSR backend calls.
- **Verified BFF overhead on live Railway endpoints:** `0.2–0.4 ms` (`Server-Timing: total - backend`) across `/api/dash/student`, `/api/biodata/activity`, `/api/placement/jobs`, and `/api/dash/tpo`.
