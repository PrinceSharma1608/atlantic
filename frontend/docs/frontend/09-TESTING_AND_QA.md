# 09 · Testing and QA

## Pyramid
| Layer | Tool | What |
|---|---|---|
| Unit | Vitest | validators, formatters, key mappers, `next`-redirect helper, JWT decode, eligibility display logic |
| Component | Testing Library + MSW | forms (login, signup, OTP, apply dialog), DataTable/Card switch, StageTimeline, EmptyState actions |
| E2E | Playwright | critical flows at **mobile and desktop** viewports |
| A11y | axe (jest-axe + @axe-core/playwright) | every route in both themes |
| Visual | Playwright screenshots | key screens light/dark × mobile/desktop (baseline reviewed manually) |
| Performance | Lighthouse CI | `/login`, `/home`, `/jobs` on mobile and desktop profiles |

## Playwright projects
| Name | Viewport | Notes |
|---|---|---|
| desktop-1280 | 1280×800 | primary desktop |
| desktop-1920 | 1920×1080 | wide |
| tablet | 820×1180 | |
| mobile-375 | 375×812 | touch, iPhone-class |
| mobile-360 | 360×740 | smallest supported |

All e2e specs run on at least `desktop-1280` and `mobile-375`; layout-sensitive ones on all five.

## Critical e2e flows
1. Signup → check-inbox state (mock email success), 409, 503 states.
2. Login success / invalid credentials / 429.
3. First login → set password → onboarding (3 steps) → home.
4. Forgot password: email → OTP (invalid then valid) → new password → login.
5. Jobs: filter, open detail (two-pane on desktop, route on mobile), see eligibility reasons, apply with resume, see success and application row.
6. Double-click Apply sends one request (idempotency).
7. Profile: edit editable field, academic fields locked, upload/delete resume, set primary.
8. Notifications: mark read, mark all, count syncs with bell and dashboard.
9. Offers: accept with confirmation.
10. Session expiry: 401 → login with return URL → back to the original page.
11. Theme toggle persists after reload.
12. Count consistency: dashboard counts equal list counts (guards the original bug class).

## Layout assertions (every route)
- No horizontal scroll at 360 px (`document.scrollingElement.scrollWidth <= innerWidth`).
- Primary actions visible without being covered by BottomNav/keyboard.
- Touch targets ≥ 44 px on mobile projects.
- No content overflow clipping in dark mode.

## Definition of done (per feature)
- [ ] Desktop and mobile layouts implemented to `06-SCREENS_AND_FLOWS.md`.
- [ ] Loading, empty, error, populated states implemented.
- [ ] Types strict; no `any`; lint and typecheck clean.
- [ ] Unit/component tests for logic and forms.
- [ ] E2E for the primary path where the feature is critical.
- [ ] axe clean in light and dark.
- [ ] Reduced-motion verified.
- [ ] Docs updated if the contract or rules changed.

## Manual QA matrix (before release)
Browsers: latest Chrome, Safari (iOS), Firefox, Samsung Internet. Devices: one small Android (360 px), one iPhone with notch, one tablet, one laptop. Network: throttled Slow 4G run of login → jobs → apply.

## Load/perf checks (frontend-side)
- Bundle budget: initial JS ≤ 180 KB gzip for `/login`, ≤ 250 KB for `/home`.
- No request waterfalls: dashboard fetches in parallel.
- A k6 or Locust script (owned by backend) hits `/jobs/` and `/jobs/{id}/apply/` for a deadline-spike scenario; the frontend side verifies no retry storms (query retry limited to 1, with backoff, none for 4xx).

## Sprint 02 · Coverage Additions
- Unit (`tests/unit/biodata-sprint2.test.tsx`): NULL-only editability (`0`, `false`, `""`), semester-keyed SGPA, 5-shape `normalizeErrorPayload`, Aadhaar/PAN `scrubSensitiveData`, frontend completeness, validators, 2-decimal formatting, and real-mode `"Coming soon"` state.
- E2E (`tests/e2e/sprint2-biodata.spec.ts`): locked populated fields & tooltip, no-op save `"Nothing new to save"`, masked Aadhaar never resubmitted, SGPA addition with locked grades, qualification create document check, verified qualification delete disabled, and data-derived onboarding resumption.
