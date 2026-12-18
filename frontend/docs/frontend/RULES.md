# RULES

Binding rules for every contributor, human or AI agent, working on the MUJ ATLANTIC frontend. If a rule conflicts with a request, follow the rule and say so.

## 1. Git and repository
1. **Never commit or push to `main`.** All work happens on a `frontend/*` branch (e.g. `frontend/auth-login`).
   Push to explicit `frontend/*` refspecs; `main` is updated only by a reviewed merge.
2. One logical change per commit; conventional commits: `feat(auth): …`, `fix(jobs): …`, `docs: …`, `chore: …`, `test: …`, `refactor: …`.
3. Do not modify backend code (any Django/Python files) or anything outside `frontend/` and `docs/frontend/` unless explicitly told to.
4. Never commit secrets, `.env*` (except `.env.example`), build output, or `node_modules`.
5. Do not force-push shared branches. Do not rewrite history others may have pulled.
6. PRs: title in conventional style, description lists what changed, screenshots for **both desktop and mobile**, and test notes.
7. Docs are part of the change: update `04-API_CONTRACT.md` when an endpoint status or shape changes.

## 2. Scope and source of truth
8. Read `docs/frontend/01…11` before coding. `04-API_CONTRACT.md` is the API source of truth; `06-SCREENS_AND_FLOWS.md` is the UI source of truth.
9. Documented (✅) endpoints are implemented exactly as written. Proposed (🟡) endpoints are mocked with MSW and typed in `src/types/api.ts`; never invent a request to a backend route that is not in the contract.
10. If something is ambiguous, choose the simplest option consistent with the docs, record it in `docs/frontend/DECISIONS.md`, and continue. Ask the human only for irreversible or product-level questions.
11. No recruiter features, no student editing of official Placement Cell fields (`cgpa`, `active_backlogs`, `total_backlogs`, `lateral_entry`, `education_gap_years`, `profile_verified`, `verified_at`), no extra roles in v1.
11b. **NULL-only rule (`/biodata/*`):** students may only fill fields that are currently `null` on the backend. Any non-null value (including `0`, `false`, `""`) is locked and never resubmitted; verified qualifications are completely locked.
11c. **Capability flags (`src/lib/config/capabilities.ts`):** never fake success against a real backend. Sections without backend endpoints render `"Coming soon"` when `capabilities.mockModules` / `capabilities.fileManager` is `false`.
11d. **Sensitive fields:** `aadhaar_no` and `pan_no` must use `autoComplete="off"`, never be logged, never appear in URLs, query keys, analytics, or Sentry (`scrubSensitiveData`), and masked values must never be resubmitted.

## 3. TypeScript and code quality
12. TypeScript `strict: true`. No `any` (use `unknown` + narrowing). No non-null `!` without a comment explaining why.
13. Layering: `app → features → components → lib`; imports flow downward only. Components never call `fetch` directly; they use feature hooks.
14. All API access through `lib/api/client.ts`. Snake_case ↔ camelCase conversion happens only there.
15. One component per file, named exports, PascalCase files for components, kebab-case for everything else.
16. Server Components by default; add `"use client"` only where needed (state, effects, browser APIs, Framer Motion).
17. No dead code, no commented-out code, no `console.log` in committed code.
18. Prefer composition over configuration flags; extract after the third repetition, not before.
19. Keep functions small and pure where possible; side effects live in hooks and handlers.
20. Every exported function or hook with non-obvious behavior has a one-line doc comment. Do not narrate obvious code.

## 4. Styling and responsive design
21. Tailwind utilities with design tokens (`bg-background`, `text-foreground`, `border-border`, `text-primary`). **No hard-coded hex colors** in components.
22. **Desktop and mobile are equal priorities.** Do not write mobile-first-only or desktop-only screens. Every screen implements both layouts from `06-SCREENS_AND_FLOWS.md`.
23. Use CSS (Tailwind breakpoints) for responsiveness. Use `useMediaQuery` only to swap component structures (Dialog ↔ Sheet, Table ↔ Cards).
24. No horizontal scroll at 360 px for primary content. Tables must degrade to cards below `md`.
25. Touch targets ≥ 44×44 px on mobile; hover-only affordances need a tap/keyboard equivalent.
26. Respect safe-area insets for sticky bars and BottomNav.
27. Both themes must work. Test every new view in light and dark.
28. Use fixed aspect ratios or reserved space for images and skeletons to prevent layout shift.

## 5. Animation (Framer Motion)
29. Use the shared spring `{ type: "spring", stiffness: 100, damping: 20 }` instead of linear/ease curves for movement.
30. Orchestrate groups with variants (`staggerChildren`, `delayChildren`); do not hand-time with `setTimeout`.
31. Interactive elements (buttons, cards, nav items, list rows that navigate) use `whileHover` (pointer devices only) and `whileTap`.
32. Anything that mounts/unmounts conditionally (modals, sheets, dropdowns, toasts, drawers) is wrapped in `AnimatePresence` with an explicit `exit`.
33. Animate only `transform` and `opacity`. Wrap the app in `MotionConfig reducedMotion="user"`.
34. No animation may block interaction or delay content visibility by more than ~300 ms.

## 6. Data, state and errors
35. Server state in TanStack Query using the central `qk` keys; no ad-hoc string keys.
36. Forms: React Hook Form + Zod; validation messages are specific and kind.
37. Every data view implements loading (skeleton), empty (with next action), error (with retry + request ref), and populated states.
38. **Every count shown must come from the same query as the list it represents** (or from the dashboard endpoint defined to match it). Never compute a headline number from a different source.
39. Lists are paginated; never request unbounded data. Search inputs are debounced (300 ms). Filters live in the URL.
40. Mutations: disable the trigger while pending; apply uses an `Idempotency-Key`; retry only idempotent GETs, max 1 retry, never on 4xx.
41. Map errors via `ApiError`; do not show raw backend messages for 5xx. 401 → clear session and redirect with return URL; 429 → countdown.

## 7. Security
42. The JWT is **only** in the httpOnly cookie handled by the BFF. Never store tokens, passwords, OTPs, or PII in `localStorage`, `sessionStorage`, cookies readable by JS, URLs, or logs.
43. The browser calls only same-origin `/api/*`. `BACKEND_URL` is never exposed to the client.
44. Sanitize any HTML from the API (DOMPurify allowlist) before rendering; avoid `dangerouslySetInnerHTML` otherwise.
45. Validate the `next` redirect parameter with the shared helper (relative paths only).
46. Set correct `autocomplete`/`inputmode` attributes on auth inputs.
47. Follow `08-SECURITY.md`; run its release checklist before any release PR.

## 8. Accessibility
48. Semantic HTML first; ARIA only to fill gaps. One `h1` per page.
49. Every interactive element is keyboard reachable with a visible focus ring; dialogs trap and restore focus.
50. Inputs have visible labels (label above the field), errors via `aria-describedby` + `aria-invalid`, async status via `aria-live`.
51. Color is never the only signal (icon/text accompany status colors).
52. Meet WCAG 2.1 AA contrast in both themes.

## 9. Testing
53. Logic gets unit tests; forms and key components get component tests with MSW; critical flows get Playwright tests at `desktop-1280` and `mobile-375` at minimum.
54. A feature is not done until it meets the Definition of Done in `09-TESTING_AND_QA.md`.
55. Do not skip, `.only`, or delete failing tests to go green; fix the cause or document a known gap in the PR.

## 10. Performance
56. Respect bundle budgets (`09-TESTING_AND_QA.md`). Lazy-load heavy, rarely used pieces (calendar, charts, PDF preview, admin).
57. Use `next/image` and `next/font`. No layout-shifting fonts or images.
58. No polling faster than 30 s; pause polling when the tab is hidden.

## 11. Working agreements for AI agents
59. Work in small, verifiable steps: implement → run lint/typecheck/tests → commit.
60. Run `pnpm lint && pnpm typecheck && pnpm test` before every commit; run Playwright before marking a phase complete.
61. After each phase, summarize: what was built, what is mocked, what is blocked, and what the human must decide. Update `11-ROADMAP_AND_TASKS.md` statuses.
62. Never claim something works without having run it. State what was and wasn't verified.
63. Do not add dependencies casually. Justify any new dependency in the PR (size, maintenance, alternatives). Prefer what is already in the stack.
64. Do not change these rules or the contract to make your own work easier; propose changes in the PR description instead.

## 6. Placement & TPO Contracts
32. All backend paths must live in `src/lib/api/routes.ts`; BFF proxy passes 4xx error payloads through untouched.
33. Treat `SELECTED` as company selection only, never as confirmed `PLACED`.
34. Guard all CSV/XLSX exports against spreadsheet formula injection (`=`, `+`, `-`, `@` prefixed with `'`) and keep `reg_no` as a 10-digit string.
