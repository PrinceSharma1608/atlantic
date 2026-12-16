# 01 · Overview

## What this is
MUJ Kite v2 is a placement portal for Manipal University Jaipur (MUJ). It replaces the current `dev-kite.mujdcrp.cloud` site and acts as the college's "Superset": students browse placement drives, check eligibility, apply, and track applications; the placement cell manages drives, student data and announcements.

This document set describes the **frontend**. The backend is Django REST (JWT) built by a separate developer. The frontend is built by one developer with AI-agent assistance.

## Goals
1. Reliable, consistent data: every count in the UI comes from the same source as the list it links to.
2. Clear next actions everywhere: no dead-end empty states, no unexplained "Pending".
3. Equal-quality **desktop and mobile** experiences (not mobile-first, not desktop-first).
4. Secure by default for ~5000 users.
5. Fast to build and safe to change: typed API client, mocks for unbuilt endpoints, strict rules for agents.

## Non-goals (v1)
- Recruiter/company portal (placement cell enters all company data).
- Student editing of academic records (CGPA, SGPA, backlogs): uploaded by the placement cell via Excel after every semester.
- Native mobile apps.
- Real-time sockets (polling first).

## Users and roles
| Role | Can do |
|---|---|
| Student | Sign up with MUJ email, onboard, manage profile and resumes, browse jobs, see eligibility, apply, track applications, view offers, notifications, announcements |
| Placement Admin | Everything an admin needs: upload semester Excel, create/manage drives, publish shortlists, post announcements, flag students, view analytics |

The role model is a string enum so a `recruiter` role can be added later.

## Core user journey (student)
1. Enter MUJ email on `/signup` → backend emails a generated password.
2. Log in on `/login` with that password.
3. First login: forced to set own password (when backend marks it temporary).
4. Onboarding wizard: personal details → contact/links → resume.
5. Home: see completeness, deadlines, eligible drives.
6. Jobs: filter, read eligibility reasons, apply with a chosen resume.
7. Applications: follow stage timeline until an offer or rejection.
8. Offers: accept or decline.

## Assumptions (change here first if wrong)
- The five documented `/accounts/` endpoints work as documented (see 04-API_CONTRACT.md).
- All other endpoints are **proposed** by the frontend and mocked with MSW until the backend delivers them.
- The frontend lives in a `frontend/` directory on a branch named `frontend/*`, never committed to `main`.
- Students are the only self-service signups; admins are created by the backend.
- DRF default pagination shape is used for lists.

## Success criteria
- A new student can go from signup to a submitted application on a phone or a laptop without help.
- Lighthouse 90+ (performance, accessibility, best practices) on mobile and desktop profiles for core routes.
- Zero horizontal scroll at 360 px for primary content; no layout that only works at one size.
- 5000 concurrent-ish users handled by the frontend with no per-request heavy computation (all heavy logic is server-side).

## Document map
See `README.md` in this folder.
