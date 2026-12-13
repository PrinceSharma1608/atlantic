# Frontend Decisions Log

Every non-obvious decision made during implementation is appended here, one line each.

- [Orient] Git repository initialized with default branch `main` and active working branch `frontend/foundation`; no commits made on `main`.
- [Orient] `${BACKEND_URL}/schema/` was unreachable at setup (`http://127.0.0.1:8000/schema/`); documented `/accounts/` types are hand-written in `src/types/api.ts` per `04-API_CONTRACT.md` until OpenAPI schema is available.
- [F0.6/F0.7] When `NEXT_PUBLIC_USE_MOCKS=true`, `src/instrumentation.ts` starts MSW in Node (`msw/node`) to intercept server-to-server `${BACKEND_URL}` calls from the Next.js BFF so real `httpOnly` `kite_session` cookies, `middleware.ts`, and `/api/proxy/*` allowlist/error normalization still execute identically to production; `src/mocks/browser.ts` is also provided for browser-only mocking if needed.
- [F0.1] Installed Next.js 16 (App Router), React 19, Tailwind CSS v4, shadcn/ui-compatible Radix primitives, Framer Motion, TanStack Query v5, React Hook Form + Zod, Zustand, Vitest, and Playwright inside `frontend/` with `pnpm`.
- [F0.1] Omitted `cacheComponents: true` from `next.config.ts` so dynamic cookie/header reads in auth layouts and nonces work without PPR `<Suspense>` restrictions.
- [F0.2] Mapped `src/styles/tokens.css` HSL variables into Tailwind v4 `@theme inline` tokens in `src/app/globals.css` (`bg-background`, `text-foreground`, `bg-surface`, `text-primary`, etc.) with `[data-theme="dark"]` switched via an inline nonce'd `<head>` script before paint.
- [F0.6] Used Next.js 16's `src/proxy.ts` (`export function proxy`) in place of the deprecated `middleware.ts` convention, with pure route-guard logic in `src/lib/auth/guards.ts` and dynamic nonce CSP generation.
- [F0.6] `kite_session` sets `secure` dynamically from `isSecureRequest(request)` (`x-forwarded-proto` / `nextUrl.protocol === "https:"`) so `httpOnly; SameSite=Lax` cookies work in local HTTP `next start` tests across Safari/WebKit as well as HTTPS production.
- [F1.4] `apiFetch` strips trailing slashes on `/api/proxy/...` client requests to avoid Next.js `308` redirects, while `api/proxy/[...path]/route.ts` appends a trailing slash before forwarding to Django REST (`04-API_CONTRACT.md`).
- [Realign] Realigned OTP to 7 digits (`OTP_LENGTH = 7`, 5 attempts) and renamed role `"admin"` to `"tpo"`, deriving `id` (`user_id`) and `role` strictly from JWT claims (`exp` fallback 1h) while `/accounts/me/` supplies only `full_name` and onboarding flags.
- [Realign] Kept strict `STUDENT_EMAIL_REGEX` on `/signup` only; `/login` accepts `@muj.manipal.edu` and `@jaipur.manipal.edu` and maps both 400 and 401 from `/accounts/logon/` to `"Invalid email or password"`.
- [Realign] Updated `gen:api` target to `${BACKEND_URL}/api/schema/`, treated 500 on `/accounts/resetpw/` and `/accounts/newpw/` as retryable `"Something went wrong, try again."`, and made `SessionExpiredDialog` allow reviewing/copying unsaved page edits before re-login.
- [Realign] Aligned student profile/academics types, mocks, onboarding (`full_name` empty after signup, `phone`, `whatsapp_number`, `date_of_birth`, `gender`; links optional pending backend support), and `/profile` UI (`reg_no`, `degree`, `mode`, `active_backlogs`, `qualifications`, SGPA-only semesters) with `database/models.py`.
