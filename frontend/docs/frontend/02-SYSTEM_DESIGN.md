# 02 · System Design

## 1. Context

```
 Student / Admin browser (desktop + mobile)
            │  HTTPS
            ▼
 ┌─────────────────────────────┐
 │  Next.js app (frontend)     │
 │  • UI (App Router, RSC)     │
 │  • BFF route handlers       │  /api/auth/*, /api/proxy/*
 └──────────────┬──────────────┘
                │ server-to-server HTTPS, Authorization: Bearer <JWT>
                ▼
 ┌─────────────────────────────┐        ┌───────────────┐
 │  Django REST API (backend)  │───────▶│ PostgreSQL    │
 │  /accounts/*, /students/*…  │        └───────────────┘
 │  JWT, OpenAPI /schema/      │───────▶ SMTP (Django mailer)
 └─────────────────────────────┘───────▶ File storage (resumes)
```

The browser never talks to Django directly. The Next.js server is a thin **backend-for-frontend (BFF)**:
- keeps the JWT in an httpOnly cookie,
- attaches it to proxied requests,
- hides the backend origin and avoids CORS and cross-site-cookie problems,
- normalizes errors into one shape for the UI.

## 2. Why a BFF
`POST /accounts/logon/` returns `{ "token": "<JWT>" }` in the JSON body. Storing that in `localStorage` exposes it to any XSS. With the BFF, the token is set as an httpOnly cookie by a route handler and never reaches client JavaScript. It also lets the frontend and backend be deployed on unrelated domains (important because hosting is undecided).

## 3. Request flow

**Login**
1. Browser → `POST /api/auth/login {email, password}` (Next.js).
2. Handler → `POST {BACKEND}/accounts/logon/`.
3. On 200: handler sets `atlantic_session` cookie (httpOnly, Secure, SameSite=Lax, Path=/, Max-Age derived from JWT `exp`), then resolves role & `user_id` from JWT claims (plus `GET /biodata/personal/` for students).
4. On 401: returns `{ message }` with 401; UI shows a generic "Invalid email or password".

**Authenticated data call**
1. Browser (TanStack Query) → `GET /api/proxy/jobs/?page=1`.
2. Proxy reads cookie, forwards to `{BACKEND}/jobs/?page=1` with `Authorization: Bearer`.
3. 401 from backend → proxy clears cookie, returns 401; client redirects to `/login?reason=expired`.

**Public calls** (`signup`, `resetpw`, `validate`, `newpw`) go through `/api/auth/*` handlers that forward without a token.

## 4. Scale considerations (~5000 users)
Frontend responsibilities:
- Static/streamed shells (server components) for layouts; data via client queries with cache.
- TanStack Query: `staleTime` 30–60 s for lists, longer for reference data (cycles); request de-duplication; no polling faster than 30 s; polling pauses when the tab is hidden.
- Pagination everywhere (page size 20); never fetch "all students".
- Debounced search (300 ms); filters sync to URL so views are shareable and cacheable.
- Apply button: disabled while pending; client sends an idempotency key header (`Idempotency-Key`) so double taps can't double-apply (backend should honor it, and also enforce a unique constraint).
- Static assets on a CDN (any free host provides this); campus hero image served in responsive sizes.
- Deadline-day spikes: the Jobs list and job detail are the hot paths; both are cacheable GETs and the proxy must not add heavy work.

Backend responsibilities (for the contract, not built here): server-side eligibility computation, DB indexes, rate limiting, async email.

## 5. Environments
| Env | Frontend | Backend | Data |
|---|---|---|---|
| local | `next dev` on :3000 | Django on :8000, or MSW mocks (`NEXT_PUBLIC_USE_MOCKS=true`) | dev DB / mocks |
| staging | free host preview | staging Django | seeded test data |
| production | chosen host | production Django | real data |

## 6. Failure modes and UX
| Failure | UX |
|---|---|
| Backend unreachable | Full-page "Can't reach the server", retry button; cached data stays visible with a stale banner |
| 401 | Redirect to login with notice, return-to URL preserved |
| 403 | "You don't have access" page with link home |
| 404 | Friendly not-found with search/back |
| 409 | Contextual message (e.g. already applied → show application) |
| 429 | Toast "Too many attempts. Try again in N seconds" and disable the control with a countdown |
| 5xx | Toast with retry; mutation buttons re-enable |
| Email failure on signup (503) | Inline message with retry; never claims success |

## 7. Observability
- Sentry (free tier) for client and server errors; scrub PII.
- Web-vitals reporting to console in dev and to Sentry/analytics in prod.
- Request IDs: BFF generates `X-Request-Id`, forwards it, includes it in error toasts ("Ref: abc123") to ease support.

## 8. Decisions log
| # | Decision | Reason |
|---|---|---|
| D1 | BFF proxy with httpOnly cookie | Token safety, hosting flexibility |
| D2 | DRF-style pagination `{count,next,previous,results}` | Matches Django defaults |
| D3 | OpenAPI-generated types for documented routes, hand-written types + MSW for proposed routes | Backend contract incomplete |
| D4 | URL as source of truth for filters | Shareable, back-button friendly |
| D5 | Desktop and mobile get separately designed layouts for key screens | Product requirement |
| D6 | Polling before sockets | Simplicity at 5000 users |
