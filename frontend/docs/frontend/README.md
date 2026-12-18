# MUJ ATLANTIC: Frontend Documentation

Planning set for the MUJ ATLANTIC frontend (placement portal for Manipal University Jaipur, replacing the legacy Kite portal). Read in order; `RULES.md` is binding.

| File | Purpose |
|---|---|
| [01-OVERVIEW.md](01-OVERVIEW.md) | Product, goals, non-goals, roles, journey, assumptions |
| [02-SYSTEM_DESIGN.md](02-SYSTEM_DESIGN.md) | System context, BFF, request flows, scale, failure modes, decisions |
| [03-ARCHITECTURE.md](03-ARCHITECTURE.md) | Stack, folder layout, layering, data/auth/state/responsive/animation architecture |
| [04-API_CONTRACT.md](04-API_CONTRACT.md) | Documented ✅ and proposed 🟡 endpoints, shapes, pagination, errors |
| [05-DESIGN_SYSTEM.md](05-DESIGN_SYSTEM.md) | Tokens, typography, components, desktop/mobile behavior, motion, a11y |
| [06-SCREENS_AND_FLOWS.md](06-SCREENS_AND_FLOWS.md) | Every route with Desktop and Mobile layouts and behaviors |
| [07-DATA_MODEL_AND_TYPES.md](07-DATA_MODEL_AND_TYPES.md) | TS types, Zod validation, query keys, mock data rules |
| [08-SECURITY.md](08-SECURITY.md) | Threat model, cookie/headers, BFF rules, release checklist |
| [09-TESTING_AND_QA.md](09-TESTING_AND_QA.md) | Test pyramid, viewports, e2e flows, definition of done |
| [10-DEPLOYMENT_AND_CI.md](10-DEPLOYMENT_AND_CI.md) | Hosting options, Docker, CI pipeline, release flow |
| [11-ROADMAP_AND_TASKS.md](11-ROADMAP_AND_TASKS.md) | Phases, tasks with acceptance criteria, dependencies, risks |
| [RULES.md](RULES.md) | Binding rules for humans and AI agents |
| [MASTER_PROMPT.md](MASTER_PROMPT.md) | Self-contained prompt to hand to a build agent |
| [FRONTEND_PLAN.md](FRONTEND_PLAN.md) | Earlier planning notes and API gap analysis (background) |

## Placement in the repository
Docs live in `docs/frontend/`. The app lives in `frontend/` (to be created). Both on a `frontend/*` branch; never on `main`.

## Key decisions at a glance
- Next.js App Router + TypeScript + Tailwind + shadcn/ui + Framer Motion + TanStack Query.
- BFF proxy keeps the JWT in an httpOnly cookie.
- Documented account endpoints implemented as-is; all other endpoints proposed and mocked until the backend ships them.
- Desktop and mobile designed as equals, with distinct layouts per screen.
- Students see academic data read-only (placement cell uploads Excel after each semester).
- No recruiter portal in v1.
