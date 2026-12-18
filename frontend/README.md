# MUJ ATLANTIC Frontend

Training & Placement Portal for Manipal University Jaipur (`Next.js` App Router, TypeScript strict mode, Tailwind CSS, Framer Motion, TanStack Query, React Hook Form + Zod, and MSW mocks).

## Quick Start

```bash
pnpm install
cp .env.example .env.local
# Use MSW mocks when running without Django:
NEXT_PUBLIC_USE_MOCKS=true pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

## Environment Variables

- `BACKEND_URL`: Django API origin used server-side by the BFF (never exposed to browser code).
- `NEXT_PUBLIC_APP_NAME`: Application display name (defaults to `MUJ ATLANTIC`).
- `NEXT_PUBLIC_USE_MOCKS`: Set `"true"` for MSW-backed demos/tests; `"false"` to talk to real Django `/accounts/*` and `/biodata/*` endpoints.
- `NEXT_PUBLIC_FILE_MANAGER_READY`: Enable document/resume file upload linking when backend File Manager ships.
- `SESSION_COOKIE_NAME`: httpOnly cookie name (defaults to `atlantic_session`).

## Checks

```bash
pnpm lint
pnpm typecheck
pnpm test
NEXT_PUBLIC_USE_MOCKS=true pnpm build
pnpm test:e2e --project=desktop-1280 --project=mobile-375
```
