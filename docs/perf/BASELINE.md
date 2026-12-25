# MUJ Atlantic — Performance Baseline

**Measured at:** 2026-12-25T11:59Z (17:29 IST)
**Branch:** `frontend/main-dev` (merged `origin/main` at `ae89849` -> `cff0885`)
**Target:** `https://atlantic-muj.vercel.app` (Vercel) + Railway dev backend + Neon PostgreSQL

---

## 1. Lighthouse (Live `https://atlantic-muj.vercel.app`, Throttled)

> **Note on authenticated routes:** `frontend/.env.local` contains `SMOKE_STUDENT_PASSWORD` without a matching email or TPO credential (`disha.2427030215@muj.manipal.edu`, `sample.2427030001@muj.manipal.edu`, `prince.2427030565@muj.manipal.edu`, `demo.2400000001@muj.manipal.edu`, `student.2412345678@muj.manipal.edu` all returned `401 Invalid email or password`). Therefore, live Lighthouse could only be run unauthenticated on `/login`; `/home`, `/jobs`, `/profile`, and `/admin/dashboard` redirect to `/login` when unauthenticated.

| Route | Mode | Perf Score | FCP | LCP | TBT | CLS | Speed Index | JS Bytes | Image Bytes | Total Bytes |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `/login` | Mobile | **88** | 1.0 s | 1.0 s | **470 ms** | 0 | 2.5 s | 331,336 B (323.6 KB) | **819,255 B (800 KB)** | 1,200,378 B |
| `/login` | Desktop | **100** | 0.3 s | 0.8 s | 0 ms | 0 | 0.7 s | 331,490 B (323.7 KB) | **825,585 B (806 KB)** | 1,206,957 B |

### Key Asset Bottlenecks Observed
- `frontend/public/atlantic-icon.png`: **714 KB** (731 KB) PNG loaded as favicon & logo.
- `frontend/public/images/muj-dome.webp`: **371 KB**; `muj-dome-mobile.webp`: **314 KB**.
- Every page is forced to `ƒ (Dynamic)` SSR because `RootLayout` calls `await headers()` to read `x-nonce` for the inline theme script.

---

## 2. Live API Path Timing (10 Runs Each)

Measured from local network to `https://atlantic-muj.vercel.app` (2026-12-25T11:59:44Z):

| Endpoint | Status | First Request | p50 | p95 | All 10 Runs (ms) |
|---|---|---:|---:|---:|---|
| `/api/health` | 200 | 345 ms | 155 ms | 345 ms | 345, 138, 155, 135, 138, 153, 163, 129, 161, 165 |
| `/api/auth/session` (unauth) | 401 | 165 ms | 139 ms | 165 ms | 165, 136, 135, 131, 146, 146, 151, 123, 139, 132 |
| `/api/auth/login` (invalid creds) | 401 | 550 ms | **600 ms** | **725 ms** | 550, 604, 617, 600, 543, 587, 725, 611, 471, 553 |
| `/api/proxy/api/dash/student` (unauth) | 401 | 135 ms | 135 ms | 227 ms | 135, 177, 132, 132, 149, 135, 227, 147, 129, 129 |
| `/api/proxy/api/biodata/personal` (unauth) | 401 | 139 ms | 146 ms | 191 ms | 139, 139, 156, 150, 137, 147, 191, 143, 146, 136 |
| `/api/proxy/api/placement/jobs` (unauth) | 401 | 131 ms | 135 ms | 155 ms | 131, 151, 155, 134, 134, 138, 133, 137, 135, 132 |
| `/api/proxy/api/dash/tpo` (unauth) | 401 | 132 ms | 133 ms | 148 ms | 132, 133, 133, 131, 144, 148, 147, 132, 131, 145 |

### Direct Backend Cold-Start Observation
- First request to `$BACKEND_URL/api/biodata/degrees/` (unauth, 401): **1,009 ms** (vs ~135–155 ms warm Vercel edge/BFF, ~450–600 ms BFF→Railway→Neon round-trip on `/api/auth/login`).
- Neon scale-to-zero / Railway cold start adds ~400–850 ms on the first idle request.

---

## 3. Server-Timing Instrumentation (Step 1c)
Added `frontend/src/lib/bff/server-timing.ts` and wired `Server-Timing` (`backend`, `parse`, `session`, `total`) into:
- `/api/proxy/[...path]`
- `/api/auth/session`
- `/api/auth/login`
- `resolveUserFromToken()` in `src/lib/auth/session.ts`

Disabled in production unless `ENABLE_SERVER_TIMING=true` is set.

---

## 4. `next build` Bundle Analysis (Baseline)

`next build` (Next.js 16.5.1, Turbopack):
- **All 49 routes** are `ƒ (Dynamic)` except `/icon.png` and `/apple-icon.png`.
- **Shared root/layout JS** (`rootMainFiles` + `polyfillFiles`): **168.9 KB** gzipped (plus `Providers` bringing `/_not-found` and `/` to **279.9 KB** gzipped).
- **Total static JS chunks**: 73 files, **850.7 KB** gzipped total.

### Per-Route First Load JS (Gzipped)

| Route | First Load JS (gz) | Chunks | Notes |
|---|---:|---:|---|
| `/admin/jobs/[id]` | **476.0 KB** | 22 | Includes `xlsx` (132.7 KB gz) statically |
| `/admin/reports` | **464.4 KB** | 21 | Includes `xlsx` (132.7 KB gz) statically |
| `/help` | **370.7 KB** | 21 | |
| `/profile` | **367.5 KB** | 22 | |
| `/change-password` | **346.3 KB** | 19 | |
| `/login` | **345.3 KB** | 18 | Over 170 KB target by +175.3 KB |
| `/onboarding` | **342.6 KB** | 19 | |
| `/announcements` | **336.3 KB** | 21 | Includes `isomorphic-dompurify` |
| `/home` | **330.2 KB** | 20 | Over 170 KB target by +160.2 KB |
| `/admin/imports` | **327.4 KB** | 19 | |
| `/admin/dashboard` | **325.1 KB** | 19 | |
| `/jobs` | **325.0 KB** | 19 | |
| `/_not-found` | **279.9 KB** | 14 | Root `Providers` pulls `framer-motion` + `@radix-ui/react-tooltip` + `@tanstack/react-query` |

### Top JS Chunks (Gzipped)
1. `3fr7f4ak5e733.js` — **132.7 KB gz** (392.7 KB raw): `xlsx` (SheetJS)
2. `343-igisov89y.js` — **70.4 KB gz** (223.9 KB raw): Next.js / React runtime
3. `3g9ewlvvwxj8j.js` — **61.8 KB gz** (180.5 KB raw): `framer-motion` / UI
4. `03pugfxv-2b4r.js` — **44.1 KB gz** (158.0 KB raw): Next.js client runtime
5. `0cz1d0mv5g_q7.js` — **38.5 KB gz** (110.0 KB raw): Polyfills
6. `1v4z9ybxuy7vn.js` — **30.2 KB gz** (106.3 KB raw)

---

## 5. Identified Architectural Bottlenecks (Before Step 2)
1. **Every navigation calls Django:** `getSession()` calls `resolveUserFromToken()`, which when `NEXT_PUBLIC_FILE_MANAGER_READY=false` makes 2 parallel backend HTTP calls (`/api/biodata/personal/` and `/api/biodata/academic/`) on every Server Component render (layout + page).
2. **Blocking SSR data fetch:** `(student)/layout.tsx` and `(student)/home/page.tsx` block HTML streaming on `getSession()` + `DashboardData`.
3. **Forced Dynamic Rendering on every route:** `RootLayout` calls `await headers()` for `x-nonce`, preventing static prerendering of `/login`, `/signup`, `/forgot-password`, etc.
4. **Heavy root `Providers`:** `MotionConfig` (full `framer-motion`) and `TooltipProvider` are loaded in `app/providers.tsx` on every route.
5. **Unoptimized `atlantic-icon.png` (714 KB):** Served as favicon, apple-icon, and `<img src="/atlantic-icon.png">` instead of SVG/small WebP + sized icons (<30 KB).
6. **Heavy libraries imported statically:** `xlsx` (~133 KB gz), `isomorphic-dompurify`, full `framer-motion` (`motion.*` instead of `LazyMotion` + `m.*`), `lucide-react` / `@radix-ui` without `optimizePackageImports`.
7. **BFF Proxy:** No HTTP keep-alive connection reuse (`undici` Agent), double JSON `json()` + `NextResponse.json()` parse/stringify on pass-through responses, no `Cache-Control` pass-through or short cache for `/api/biodata/degrees/` and `/api/biodata/programs/`.
8. **Missing `vercel.json`:** No explicit function region (`bom1` / `sin1`), `maxDuration`, or immutable `Cache-Control` headers for static assets.

---

## 6. Authenticated Live Baseline (Measured 2026-12-25T14:03Z)

### Live Authenticated API Timings (`https://atlantic-muj.vercel.app`, 10 Runs Each)

| Endpoint | Status | Payload | Cold / 1st | p50 | p95 |
|---|---|---:|---:|---:|---:|
| `/api/auth/login` (Student) | 200 | — | **6,283 ms** | 921 ms | 1,064 ms |
| `/api/proxy/api/dash/student` | 200 | 2,745 B | 672 ms | 1,060 ms | 1,363 ms |
| `/api/proxy/api/biodata/personal` | 200 | 269 B | 2,114 ms | 1,224 ms | 2,114 ms |
| `/api/proxy/api/placement/jobs` | 200 | 848 B | 580 ms | 689 ms | 1,075 ms |
| `/api/proxy/api/dash/tpo` | 200 | 2,292 B | 2,434 ms | 811 ms | 2,434 ms |

### Live Authenticated Lighthouse (`https://atlantic-muj.vercel.app`, Throttled)

| Route | Mode | Perf | FCP | LCP | TBT | CLS | Image Bytes |
|---|---|---:|---:|---:|---:|---:|---:|
| `/home` | Mobile | **56** | **10.5 s** | **10.5 s** | 0 ms | 0 | 170,034 B |
| `/home` | Desktop | 99 | 0.3 s | 0.9 s | 0 ms | 0 | 731,998 B |
| `/jobs` | Mobile | 94 | 1.8 s | 1.8 s | 60 ms | 0 | 731,984 B |
| `/jobs` | Desktop | **55** | **17.7 s** | **17.7 s** | 0 ms | 0 | 142,293 B |
| `/profile` | Mobile | **66** | 1.2 s | **6.8 s** | 110 ms | 0 | 732,160 B |
| `/profile` | Desktop | 97 | 0.6 s | 0.6 s | 0 ms | 0 | 93,901 B |
| `/admin/dashboard` | Mobile | 96 | 1.1 s | 2.7 s | 0 ms | 0 | 183,363 B |
| `/admin/dashboard` | Desktop | — | `NO_FCP` | `NO_FCP` | — | — | Timed out waiting for SSR/upstream |
