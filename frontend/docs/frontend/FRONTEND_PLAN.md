# MUJ ATLANTIC: Frontend Plan

Status: planning only, no implementation yet.
Branch: `frontend/plan-v1` (never commit to `main`).
Sources: backend API reference (accounts & biodata APIs), screenshots of the legacy Kite portal, team requirements.
Not yet reviewed: the backend repo source (it was not reachable when this plan was written; see section 14).

---

## 1. Goals and constraints

| Item | Decision |
|---|---|
| Purpose | Placement portal for MUJ students; acts as the college "Superset" |
| Users | Up to ~5000 students, plus placement cell admins |
| Roles in v1 | Student, Placement Admin. No recruiter portal in v1 (keep role model extensible) |
| Academic data | Uploaded by placement cell via Excel after every semester; read-only for students |
| Auth | Backend-generated password emailed on signup, then user-controlled; OTP-based reset |
| Backend | Django REST (JWT), OpenAPI at `/schema/`, Swagger at `/swagger/`, ReDoc at `/redoc/` |
| Email | Django mailer, free SMTP |
| Hosting | Undecided, free options preferred |
| Layout | **Desktop and mobile are equal priorities.** Every screen has a desktop spec and a mobile spec, designed together |

Design principle: neither layout is a derivative of the other. Each screen is designed once with two intentional layouts (not "desktop shrunk" and not "mobile stretched").

---

## 2. Findings from the current site (screenshots)

1. Counts disagree with lists: dashboard shows Active Drives 3 and Notifications 5, while Jobs says "No Job Postings Yet" and Notifications says "all caught up".
2. "Profile Status: Pending" gives no reason or next action.
3. Announcements requires manual placement-cycle selection even when the student is enrolled in exactly one cycle.
4. Login form: password label sits below its field; "Forgot password?" is detached from the input.
5. Dashboard "Recent Activity" is an empty dead end.
6. Profile is mostly read-only with greyed dropdowns and no correction path.
7. Resume card has an unexplained warning icon and star icon with no tooltips.
8. Floating assistant button overlaps content on narrower screens.

v2 rule: every count shown anywhere must come from the same query/store as the list it links to.

---

## 3. Findings from the API reference

Endpoints (all under `/accounts/`):

| Endpoint | Method | Notes |
|---|---|---|
| `signup/` | POST | `{email}`; emails temp password. 200 / 400 / 409 `Already registered` / 503 `Failed to send password` |
| `logon/` | POST | `{email,password}`; returns `{"token": "<JWT>"}`; 401 `Invalid credentials` |
| `resetpw/` | POST | `{email}`; documented as buggy (no response for unknown email, OTP not saved correctly) |
| `validate/` | POST | `{email,otp}`; 200 or 400 `Invalid OTP`; OTP expires in 5 min, attempt-limited |
| `newpw/` | POST | `{email,otp,new_password}`; no response on invalid OTP; skips expiry and attempt checks |

Observed constraints and risks the frontend must design around:

- Error shape is `{ "message": string }` only. No field-level errors, no error codes.
- Login returns only a token: no refresh token, no user object, no role, no `must_change_password`, no onboarding status. The frontend cannot know where to route after login without extra endpoints.
- No logout, no change-password-while-logged-in, no "me" endpoint documented.
- Email regex requires `<letters>.<24 + 8 digits>@muj.manipal.edu`. The `24` prefix hard-codes one batch; later batches (25xxxxxxxx) cannot sign up.
- Signup creates the student record before sending mail. If mail fails, the user is stuck with 409 "Already registered" and no password.
- 409 on signup and the silent unknown-email behavior on reset both allow account enumeration.
- No database routes exist yet, so jobs, applications, notifications, profile and offers have no contract.

Everything in section 12 (backend asks) comes from these.

---

## 4. Tech stack

- Next.js (App Router) + TypeScript (strict)
- Tailwind CSS with CSS-variable design tokens (light and dark)
- shadcn/ui (Radix primitives) for accessible components
- Framer Motion: spring physics (`stiffness: 100, damping: 20`), `staggerChildren` orchestration, `whileHover`/`whileTap` on interactive elements, `AnimatePresence` with `exit` for modals, drawers, dropdowns, toasts
- TanStack Query for server state; React Hook Form + Zod for forms
- OpenAPI client generation from `/schema/` (`openapi-typescript` + `openapi-fetch`, or Orval)
- MSW for mocking endpoints that do not exist yet
- Vitest + Testing Library (unit), Playwright (e2e at desktop and mobile viewports)
- ESLint, Prettier, Husky + lint-staged, GitHub Actions CI

---

## 5. Authentication architecture (frontend side)

Because `logon/` returns the JWT in the response body, the frontend must decide where to hold it.

Recommended: **Next.js BFF (backend-for-frontend) proxy.**

1. Browser calls Next.js route handlers (`/api/auth/login`, etc.), same-origin.
2. The route handler calls Django, receives `{token}`, and sets it as an **httpOnly, Secure, SameSite=Lax cookie**.
3. All other data calls go through a Next.js proxy (`/api/proxy/*`) that attaches `Authorization: Bearer <token>` server-side.
4. The token never touches JavaScript, so XSS cannot steal it, and it works regardless of whether frontend and API share a parent domain.

Fallback if BFF is rejected: in-memory token plus silent re-login is not possible without a refresh token, so localStorage would be the only option; this is the weaker choice and should be avoided.

Route protection: Next.js `middleware.ts` checks the cookie and redirects unauthenticated users to `/login`; role-based layouts `(student)` and `(admin)` re-check on the server.

Additional frontend security:
- CSP, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` via `next.config`
- Zod validation mirrors the email regex and password rules on the client (server remains authoritative)
- Generic error messages for auth failures; no hints about which field was wrong
- Client-side cooldown on resend and OTP actions (UX only; real rate limiting is on the backend)
- No PII in logs, analytics or URLs; no tokens in query strings

---

## 6. User flows

### 6.1 New user

```
/signup  → enter MUJ email
  → 200: "Check your email" screen (resend with cooldown)
  → 409: "Already registered. Log in or reset password" (links)
  → 503: "Could not send email. Try again"
/login   → email + password
  → success: route by profile state
  → first login (temp password): /first-login/set-password   [needs backend flag]
/onboarding (3 steps, resumable)
  1. Personal details   2. Contact + links   3. Resume upload
→ /home
```

### 6.2 Returning user
`/login` → `/home`. "Forgot password?" sits directly under the password field.

### 6.3 Password reset
`/forgot-password` (email) → `/forgot-password/verify` (6-digit OTP, 5 min countdown, attempts remaining) → `/forgot-password/new` (new password) → `/login`.

### 6.4 Email format guidance
Signup screen shows the expected format inline (`name.2412345678@muj.manipal.edu`) and validates on blur.

---

## 7. Design system

Carry over the legacy Kite portal identity, improved:

- Palette: warm orange primary (current `#C8742B` family), cream surfaces in light mode, near-black navy surfaces in dark mode; status colors for success, warning, danger, info
- Tokens defined as CSS variables; both themes tested for WCAG AA contrast (muted text on the current site is borderline)
- Typography: one display/UI family with a clear scale; tabular numerals for CGPA and CTC
- Radius: large rounded cards (matches the current site), consistent elevation scale
- Icons: Lucide
- Theme: system default plus manual toggle, persisted
- Reduced motion: all Framer Motion animations respect `prefers-reduced-motion`

Core components: AppShell, Sidebar, BottomNav, TopBar, StatCard, DataTable, FilterBar, StatusBadge, StageTimeline, EligibilityBanner, FileDropzone, Stepper, CompletenessRing, EmptyState, Skeleton, Toast, ConfirmDialog, Drawer/Sheet, OtpInput, PasswordField (show/hide + strength).

---

## 8. Responsive strategy (desktop and mobile as equals)

Breakpoints (design both ends deliberately):

| Name | Width | Primary target |
|---|---|---|
| mobile | 360–639 | phones |
| tablet | 640–1023 | small tablets, landscape phones |
| desktop | 1024–1535 | laptops |
| wide | 1536+ | large monitors (content max-width capped) |

Rules:
- Each screen in section 9 has a **desktop layout and a mobile layout** specified; neither is an afterthought.
- Navigation: desktop uses a collapsible left sidebar (as today). Mobile uses a bottom tab bar (Home, Jobs, Alerts, Profile, More) and a top bar; secondary items live under "More".
- Master-detail screens (Jobs): desktop shows list and detail side by side; mobile shows the list, and detail opens as a full-screen route/sheet with a back button.
- Tables on desktop become stacked cards on mobile (no horizontal scrolling for primary content).
- Modals on desktop become bottom sheets on mobile.
- Touch targets at least 44×44 px; hover-only affordances always have a tap equivalent.
- Safe-area insets respected (notched phones); sticky primary actions on mobile forms.
- Floating assistant button must not cover primary actions on either layout.
- Testing: Playwright projects at 375×812, 768×1024, 1280×800 and 1920×1080 for every route.

---

## 9. Screen inventory

### 9.1 Public / auth

| Route | Desktop | Mobile |
|---|---|---|
| `/login` | Split screen: campus image left, form card right (like today) | Full-width form card over a darkened, lighter-weight background image; logo on top |
| `/signup` | Same split layout | Single column, format hint under the field |
| `/forgot-password` (+verify, new) | Centered card, 3-step | Full-screen steps, OTP input uses numeric keypad |
| `/first-login/set-password` | Centered card with strength meter | Same, sticky submit button |

### 9.2 Student

| Route | Desktop | Mobile |
|---|---|---|
| `/home` | 4 stat cards in a row; "Next up" (deadlines) and "Application status" panels; profile completeness ring | Stat cards 2×2; completeness ring first; deadlines list below |
| `/jobs` | List (left) + detail panel (right); filter bar on top | Filterable list; tap opens detail screen; filters in a bottom sheet |
| `/jobs/[id]` | Detail panel / dedicated page: role, CTC, eligibility, stages, apply | Full screen; sticky Apply button with eligibility state |
| `/applications` | Table with stage timeline per row | Cards with compact timeline |
| `/calendar` | Month + agenda panel | Agenda list with a month strip |
| `/notifications` | New / History tabs, mark all read | Same tabs, swipe to mark read |
| `/announcements` | Auto-selected active cycle; cycle switcher only if more than one | Same |
| `/profile` | Sections as cards (personal, academic, semester table, resumes, cycles) | Accordion sections; semester table becomes cards |
| `/offers` | Cards with accept/decline dialog | Cards with bottom-sheet confirm |
| `/help` | Correction request + FAQ | Same, single column |

Profile specifics:
- Academic fields (CGPA, SGPA, backlogs) are read-only with an "as of Semester N" label and a "Request correction" action.
- Resume card: tooltip/legend for the warning and primary-star icons; clear "set as primary" action.
- Profile completeness checklist replaces "Pending" with the exact missing items.

### 9.3 Admin (phase 4)

`/admin/dashboard`, `/admin/students`, `/admin/imports` (Excel upload with dry-run preview, row errors, history), `/admin/drives` (+ new, applicants), `/admin/announcements`, `/admin/flags`. Desktop is data-dense (tables, filters, bulk actions); mobile offers a read-focused, card-based view with the heavy actions (imports, bulk edit) flagged as desktop-recommended but still usable.

---

## 10. Data fetching, state and errors

- TanStack Query keys per resource; stale-while-revalidate; cursor pagination once the backend defines it
- Optimistic updates only for safe actions (mark notification read, save job); apply uses a confirmed round-trip and an idempotency expectation from the backend
- Unified error handling: map `{message}` to toasts for transient errors and inline errors for forms; a typed `ApiError` wrapper; 401 clears the session and redirects to `/login` with a "session expired" notice
- Skeletons match final layout to avoid layout shift on both desktop and mobile
- Notifications: poll every 30–60s while the tab is visible; upgrade to SSE if the backend adds it
- Counts and lists share one query so they cannot disagree

---

## 11. Performance, accessibility, quality

Performance: route-level code splitting, server components for static shells, image optimization for the campus hero (lightweight variant on mobile), bundle budget enforced in CI, Lighthouse CI targets 90+ on both mobile and desktop profiles.

Accessibility: WCAG 2.1 AA, keyboard navigation for every flow, visible focus, labelled inputs, `aria-live` for toasts and OTP errors, screen-reader-friendly timelines and tables.

Testing: unit tests for validators and API wrapper, component tests for forms, Playwright e2e for signup → login → onboarding → apply at mobile and desktop viewports.

---

## 12. Asks for the backend (to share with the backend developer)

1. Login response: add `must_change_password`, `role`, `onboarding_complete`, and basic user info, or provide `GET /accounts/me/`.
2. Add a refresh-token flow (or document session length) and `POST /accounts/logout/`.
3. Add authenticated `POST /accounts/change-password/`.
4. Fix `resetpw/` (always return the same 200 for known and unknown emails, create the OTP record correctly, return a proper DRF Response).
5. Make `newpw/` return 400 on invalid OTP and apply the same expiry and attempt limits as `validate/`.
6. Return the same response from `signup/` for new and existing emails to prevent enumeration, and send the email before committing the record (or roll back on failure) so users are not stranded.
7. Relax the `24` batch prefix in the email regex (configurable by batch/year).
8. Standardize errors: `{ "code": string, "message": string, "fields": { ... } }`.
9. Rate limiting on signup, login, resetpw, validate, newpw.
10. Define and document the missing domains: student profile, academic records, resumes (signed upload URLs), placement cycles, jobs, eligibility, applications and stages, offers, announcements, notifications, flags, Excel import endpoints, with pagination and filter conventions.
11. CORS and cookie policy decision tied to the hosting choice (same parent domain or BFF proxy).
12. Keep `/schema/` current so the typed client can be regenerated in CI.

---

## 13. Delivery phases

| Phase | Scope | Notes |
|---|---|---|
| 0 | Repo scaffold, tokens, AppShell (sidebar + bottom nav), theme, MSW, CI | No backend needed |
| 1 | Signup, login, forgot/reset password, first-login, onboarding wizard | Works against the 5 existing endpoints plus mocks |
| 2 | Home, profile, resumes, jobs list/detail, eligibility, apply, applications | Needs backend contract for each |
| 3 | Notifications, announcements, calendar, offers, help | |
| 4 | Admin: imports, drives, applicants, announcements, flags, analytics | |
| 5 | Hardening: a11y audit, load/perf, security review, deploy | |

Each phase ends with a desktop and mobile review against the screen inventory above.

---

## 14. Open items

1. **Backend repo source not reviewed.** The repo `PrinceSharma1608/atlantic` was not reachable from the planning session. Once access is available, review models, serializers, settings (CORS, JWT lifetime, throttling) and email config, and update sections 3 and 12.
2. Hosting target (affects cookie/CORS strategy; BFF proxy avoids the problem).
3. Placement policy rules (one-offer, dream-offer, tiers) for eligibility and offers logic.
4. Whether a "login with OTP" option is wanted (the current site has it; the API only has OTP for password reset).
5. Whether admins use this frontend in v1 or Django admin initially.
