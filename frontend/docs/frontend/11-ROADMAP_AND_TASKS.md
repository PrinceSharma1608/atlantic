# 11 · Roadmap and Task Breakdown

Each task lists its acceptance criteria (AC). "Both layouts" means desktop and mobile per `06-SCREENS_AND_FLOWS.md`. Tasks are ordered; later phases assume earlier ones are merged.

## Phase 0: Foundation (no backend needed)
| ID | Task | AC | Status |
|---|---|---|---|
| F0.1 | Scaffold Next.js + TS strict + Tailwind + shadcn + pnpm + ESLint/Prettier + Husky | `pnpm dev/build/lint/typecheck` pass | ✅ Done |
| F0.2 | Design tokens, theme provider (system + toggle, no flash), fonts | Light/dark verified; tokens in `tokens.css` | ✅ Done |
| F0.3 | Motion primitives (`variants.ts`, `MotionConfig`) | Spring 100/20; reduced motion honored | ✅ Done |
| F0.4 | AppShell: Sidebar (≥lg), icon rail (md), BottomNav (<md), TopBar, "More" sheet | Nav identical in function across sizes; active state; collapse persisted | ✅ Done |
| F0.5 | Shared components: StatCard, EmptyState, ErrorState, Skeletons, Toast, ConfirmDialog, ResponsiveDialog, ResponsiveTable, FilterBar, Pagination, PasswordField, OtpInput, FileDropzone, Stepper | Storybook-free demo route `/dev/components` (dev only) shows all states | ✅ Done |
| F0.6 | API layer: `apiFetch`, `ApiError`, case mapper, query keys, BFF proxy + auth handlers, middleware | Unit tests; proxy allowlist enforced | ✅ Done |
| F0.7 | MSW setup with seed data and latency | `NEXT_PUBLIC_USE_MOCKS=true` runs the whole app | ✅ Done |
| F0.8 | CI workflow, Playwright projects, axe setup | CI green on empty shell | ✅ Done |

## Phase 1: Authentication and onboarding
| ID | Task | AC | Status |
|---|---|---|---|
| F1.1 | `/signup` with email validation and all response states | Both layouts; 200/400/409/503 handled; resend cooldown | ✅ Done |
| F1.2 | `/login` + session cookie via BFF + post-login routing | Generic error; 429 countdown; `next` safe redirect | ✅ Done |
| F1.3 | Forgot password 3-step flow | OTP box UX; 5-min countdown; no secrets in URL | ✅ Done |
| F1.4 | First-login set password | Strength meter; routes to onboarding | ✅ Done |
| F1.5 | Onboarding wizard (3 steps, resumable) | Both layouts; sticky actions; per-step save | ✅ Done |
| F1.6 | Logout, session-expired modal, route guards | e2e: expiry returns to original page | ✅ Done |

## Phase 2: Student core
| ID | Task | AC | Status |
|---|---|---|---|
| F2.1 | `/home` dashboard (single dashboard query) | Counts equal list counts (e2e); completeness checklist | ✅ Done |
| F2.2 | `/profile` read + edit + academics read-only + correction CTA | Locked fields explained; semester table → cards on mobile | ✅ Done |
| F2.3 | Resumes: upload, preview, primary, delete, warnings | Type/size validation; accessible menu | ✅ Done |
| F2.4 | `/jobs` list + filters in URL | Two-pane ≥lg; sheet filters <lg; skeletons | ✅ Done |
| F2.5 | `/jobs/[id]` detail + eligibility explained | Per-rule ✓/✗; sticky Apply on mobile | ✅ Done |
| F2.6 | Apply flow with idempotency key | Double click → one request; success state | ✅ Done |
| F2.7 | `/applications` + StageTimeline + withdraw | Horizontal/vertical timeline | ✅ Done |

## Phase 3: Communication and offers
| ID | Task | AC | Status |
|---|---|---|---|
| F3.1 | Notifications page + bell + unread count polling (30–60 s, pause when hidden) | Bell == dashboard == list count | ✅ Done |
| F3.2 | Announcements (auto cycle, pinned, sanitized body) | XSS test passes | ✅ Done |
| F3.3 | Calendar + .ics export | Month/agenda desktop; strip/agenda mobile | ✅ Done |
| F3.4 | Offers accept/decline | Confirmation dialog/sheet | ✅ Done |
| F3.5 | Help / correction request | Pre-filled from profile field | ✅ Done |

## Phase 4: Admin
| ID | Task | AC | Status |
|---|---|---|---|
| F4.1 | Admin shell and guards | Role-gated | ✅ Done |
| F4.2 | Excel import: upload → dry-run → confirm → history | Row-level errors displayed; no commit without confirm | ✅ Done |
| F4.3 | Students table, flag drawer | Server pagination/search | ✅ Done |
| F4.4 | Drive builder + applicants + shortlist upload | Stepper form; validation | ⏸ Deferred (pending backend tables) |
| F4.5 | Announcements composer | Preview identical to student view | ⏸ Deferred (pending backend tables) |
| F4.6 | Analytics dashboard | Charts accessible (labels/tables) | ⏸ Deferred (pending backend tables) |

## Phase 5: Hardening
| ID | Task | AC |
|---|---|---|
| F5.1 | Accessibility audit and fixes | axe zero serious/critical; keyboard run-through |
| F5.2 | Performance pass (bundle, images, waterfalls) | Lighthouse ≥ 90 mobile and desktop |
| F5.3 | Security review against `08-SECURITY.md` | Checklist complete |
| F5.4 | Replace mocks with real endpoints as shipped; regenerate client | Contract doc statuses updated |
| F5.5 | Deployment, monitoring, runbook | Staging + production live |

## Dependencies on the backend developer
- `/api/schema/` kept current (needed from F0.6).
- `GET /accounts/me/` (needed by F1.2), `POST /accounts/change-password/` (F1.4).
- Domain endpoints in `04-API_CONTRACT.md` sections B–H in the order the phases need them.
- Hosting decision before F5.5; cookie/CORS decision is unnecessary thanks to the BFF.

## Risks
| Risk | Mitigation |
|---|---|
| Backend endpoints arrive late or differ | MSW + single types file + contract protocol (04) |
| Free hosting limits at launch-day traffic | Cacheable GETs, pagination, staging load check, college server fallback |
| Mobile/desktop divergence bugs | Shared components, both-viewport CI, layout assertions |
| Scope creep into recruiter portal | Out of scope; role enum extensible |

## Sprint 02 · Atlantic Rebrand & Biodata Sync
- [x] **S2.1** Rebrand to MUJ ATLANTIC (`atlantic_session`, `atlantic-ui-prefs`, `<Logo />`, docs/tests).
- [x] **S2.2** Sprint 02 `/biodata/*` integration, NULL-only editing, 5-shape error normalizer, `capabilities.ts`, frontend completeness, Onboarding/Profile/Resume updates, and MSW parity.

## Sprint 03 · Placement & TPO Sync
- [x] **S3.1** Centralize routes in `src/lib/api/routes.ts`, verify `atlan/urls.py` prefixes (`/placements/`, `/tpo/`), and pass 4xx backend error bodies through BFF proxy untouched.
- [x] **S3.2** Student `/jobs` + `/jobs/[id]/apply` dynamic 12-type form renderer, 403 `reasons[]` ineligible view, and 201/400 submit handling.
- [x] **S3.3** TPO `/admin/jobs`, `/admin/jobs/new`, `/admin/jobs/[id]` lifecycle management, dynamic applicants grid, formula-safe CSV/XLSX export, client-side spreadsheet `reg_nos` parser, and atomic bulk shortlist/reject/select.
