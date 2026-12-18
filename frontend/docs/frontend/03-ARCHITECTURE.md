# 03 · Frontend Architecture

## Stack
Next.js (App Router) · TypeScript strict · Tailwind CSS · shadcn/ui (Radix) · Framer Motion · TanStack Query · React Hook Form + Zod · MSW · Vitest + Testing Library · Playwright · ESLint + Prettier · pnpm.

## Directory layout (`frontend/`)

```
frontend/
├─ src/
│  ├─ app/
│  │  ├─ (auth)/                      # public, split-screen layout
│  │  │  ├─ login/page.tsx
│  │  │  ├─ signup/page.tsx
│  │  │  ├─ forgot-password/
│  │  │  │  ├─ page.tsx               # step 1: email
│  │  │  │  ├─ verify/page.tsx        # step 2: OTP
│  │  │  │  └─ new/page.tsx           # step 3: new password
│  │  │  └─ first-login/set-password/page.tsx
│  │  ├─ (student)/                   # authenticated student layout (sidebar / bottom nav)
│  │  │  ├─ onboarding/page.tsx
│  │  │  ├─ home/page.tsx
│  │  │  ├─ jobs/page.tsx
│  │  │  ├─ jobs/[id]/page.tsx
│  │  │  ├─ applications/page.tsx
│  │  │  ├─ calendar/page.tsx
│  │  │  ├─ notifications/page.tsx
│  │  │  ├─ announcements/page.tsx
│  │  │  ├─ profile/page.tsx
│  │  │  ├─ offers/page.tsx
│  │  │  └─ help/page.tsx
│  │  ├─ (admin)/admin/               # authenticated admin layout (phase 4)
│  │  │  ├─ dashboard/ students/ imports/ drives/ announcements/ flags/
│  │  ├─ api/
│  │  │  ├─ auth/{login,logout,signup,resetpw,validate,newpw}/route.ts
│  │  │  └─ proxy/[...path]/route.ts
│  │  ├─ layout.tsx  providers.tsx  not-found.tsx  error.tsx  globals.css
│  ├─ components/
│  │  ├─ ui/                          # shadcn primitives (button, input, dialog, sheet…)
│  │  ├─ layout/                      # AppShell, Sidebar, BottomNav, TopBar, PageHeader
│  │  ├─ feedback/                    # EmptyState, ErrorState, Skeletons, Toaster
│  │  ├─ data/                        # DataTable, FilterBar, Pagination, StatCard
│  │  ├─ domain/                      # StageTimeline, EligibilityBanner, JobCard, ResumeCard…
│  │  └─ motion/                      # shared variants & wrappers
│  ├─ features/                       # one folder per domain: UI + hooks + schemas
│  │  ├─ auth/  onboarding/  profile/  resumes/  jobs/  applications/
│  │  ├─ offers/  notifications/  announcements/  calendar/  support/  admin/
│  ├─ lib/
│  │  ├─ api/        client.ts  errors.ts  endpoints.ts  generated/ (from OpenAPI)
│  │  ├─ auth/       session.ts  jwt.ts  guards.ts
│  │  ├─ config.ts   env.ts  constants.ts
│  │  ├─ utils/      format.ts  date.ts  cn.ts
│  │  └─ validation/ email.ts  password.ts
│  ├─ hooks/         use-media-query.ts  use-countdown.ts  use-debounce.ts
│  ├─ styles/        tokens.css
│  ├─ mocks/         handlers/  data/  browser.ts  server.ts
│  ├─ types/         domain.ts  api.ts
│  └─ middleware.ts
├─ tests/            e2e/ (Playwright)   unit/
├─ public/
├─ .env.example
└─ package.json
```

## Layering rules
```
app/ (routes)  →  features/  →  components/  →  lib/
```
- `app/` pages are thin: compose a feature component, set metadata.
- `features/*` own domain logic: query hooks, mutations, Zod schemas, feature components.
- `components/*` are domain-agnostic or shared domain widgets; they never call the API.
- `lib/*` has no React-component imports.
- Imports only flow downward. No feature imports another feature's internals; share through `components/domain` or `lib`.

## Data layer
- `lib/api/client.ts`: single `apiFetch<T>(path, opts)` that targets `/api/proxy/*` in the browser. Returns typed data or throws `ApiError { status, message, requestId, fields? }`.
- Documented endpoints use types generated from `/schema/` (`pnpm gen:api`).
- Proposed endpoints use hand-written types in `src/types/api.ts`, mirrored by MSW handlers, and are listed in `04-API_CONTRACT.md`. When the backend ships one, the hand-written type is replaced by the generated one and the MSW handler is kept for tests only.
- Query keys are centralized: `queryKeys.jobs.list(filters)`, `queryKeys.jobs.detail(id)`, etc.
- Mutations invalidate by key; optimistic updates only for mark-read and save-job.

## Auth layer
- `src/proxy.ts` (Next.js 16): reads `atlantic_session`; if absent/expired (JWT `exp` decoded, not verified) redirect to `/login?next=…`; role check by path prefix (`/admin` needs `role=tpo` from JWT claims).
- `lib/auth/session.ts` (server): `getSession()` returns `{ token, user }` for server components.
- `features/auth/useSession()` (client): wraps `GET /api/auth/session` (returns user or 401).
- After login the user is routed by state: `must_change_password` → set-password; `!onboarding_complete` → onboarding; otherwise `next` or `/home`.

## State management
- Server state: TanStack Query.
- Form state: React Hook Form with Zod resolver.
- URL state: filters, tabs, pagination via `searchParams` helpers.
- UI state: local `useState`; a tiny Zustand store only for theme and sidebar-collapsed (persisted).
- No global Redux.

## Responsive architecture
- Tailwind breakpoints: default (≥360), `sm` 640, `md` 768, `lg` 1024, `xl` 1280, `2xl` 1536.
- `useMediaQuery` is allowed only to **swap structures** (e.g., Dialog ↔ Sheet). Prefer CSS for everything else.
- `ResponsiveDialog` component renders a centered Dialog ≥ `md` and a bottom Sheet below.
- `ResponsiveTable` renders a table ≥ `md` and a card list below, from one column definition.
- `AppShell` renders Sidebar (≥ `lg`), icon rail (`md`–`lg`), BottomNav (< `md`).
- Master-detail (Jobs): two panes ≥ `lg`; list page + detail route below.

## Animation architecture (Framer Motion)
- Shared in `components/motion/variants.ts`:
  - `spring = { type: "spring", stiffness: 100, damping: 20 }`
  - `staggerContainer = { hidden:{}, show:{ transition:{ staggerChildren:0.06, delayChildren:0.05 } } }`
  - `fadeUp`, `scaleIn`, `slideInRight` (drawers), `slideUp` (sheets).
- Interactive elements use `whileHover` and `whileTap` (buttons, cards, nav items); hover effects are disabled on touch via `@media (hover:hover)` checks.
- Anything that unmounts uses `AnimatePresence` with an explicit `exit`.
- Respect `prefers-reduced-motion` through `MotionConfig reducedMotion="user"` in providers.
- Animate `transform` and `opacity` only.

## Error boundaries
`app/error.tsx` (route-level), `app/(student)/error.tsx`, and a `QueryErrorBoundary` for panels so one failing widget does not blank the page.

## Configuration
`.env.example`:
```
BACKEND_URL=http://127.0.0.1:8000
NEXT_PUBLIC_APP_NAME="MUJ ATLANTIC"
NEXT_PUBLIC_USE_MOCKS=false
NEXT_PUBLIC_FILE_MANAGER_READY=false
NEXT_PUBLIC_SENTRY_DSN=
SESSION_COOKIE_NAME=atlantic_session
ALLOWED_EMAIL_DOMAIN=muj.manipal.edu
```
`BACKEND_URL` is server-only; the browser never sees it.

## Code generation
- `pnpm gen:api` → fetches `${BACKEND_URL}/api/schema/`, writes `src/lib/api/generated/`.
- Generated files are committed and never hand-edited.
