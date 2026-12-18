# 08 · Security

Scope: the frontend and the BFF. Backend controls (rate limiting, hashing, object-level permissions) are listed as dependencies, not built here.

## Threat model (summary)
| Threat | Mitigation |
|---|---|
| Token theft via XSS | JWT only in httpOnly cookie; strict CSP; no `dangerouslySetInnerHTML` without sanitization |
| CSRF on cookie auth | `SameSite=Lax`; BFF mutation routes require `Content-Type: application/json` and an `Origin` header matching the app origin; no state changes on GET |
| Credential stuffing / brute force | Backend throttling (dependency); client cooldowns and generic errors |
| Account enumeration | Generic login errors; signup/reset UX does not reveal more than the API already does; no existence hints in the UI beyond API messages |
| IDOR | Frontend never constructs other users' IDs for student routes; the backend must scope all `me` resources (dependency) |
| Malicious uploads | Client type/size check; backend re-validates; downloads via short-lived signed URLs; PDFs opened in a new tab with `rel="noopener noreferrer"` |
| Stored XSS via announcements | Backend sanitizes; frontend sanitizes again with DOMPurify (allowlist) before render |
| Open redirect | `next` param must be a relative path starting with `/` and not `//`; validated in one helper |
| Clickjacking | `frame-ancestors 'none'` |
| Sensitive data leakage | No PII, Aadhaar (`aadhaar_no`), or PAN (`pan_no`) in logs, URLs, query keys, or analytics events; `autocomplete="off"` on Aadhaar/PAN inputs; Sentry `beforeSend` and `scrubSensitiveData` redact emails, tokens, Aadhaar, and PAN |
| Dependency risk | Lockfile committed, `pnpm audit` in CI, Dependabot/Renovate |

## Cookie
```
Name: atlantic_session
HttpOnly; Secure; SameSite=Lax; Path=/
Max-Age: from JWT exp (fallback 8h)
```
Cleared on logout and on any 401 from the backend.

## Headers (`next.config.ts`)
```
Content-Security-Policy:
  default-src 'self';
  script-src 'self' 'nonce-…' ;
  style-src 'self' 'unsafe-inline';      # tighten if feasible with nonce
  img-src 'self' data: blob: https:;
  font-src 'self';
  connect-src 'self' <sentry-host>;
  frame-ancestors 'none'; base-uri 'self'; form-action 'self'
Strict-Transport-Security: max-age=31536000; includeSubDomains
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()
```

## BFF rules
- Proxy only an allowlist of path prefixes (`/accounts/`, `/biodata/`, `/files/`, `/students/me/dashboard/`, `/jobs/`, `/applications/`, `/offers/`, `/announcements/`, `/notifications/`, `/calendar/`, `/cycles/`, `/support/`, `/admin/`). Everything else → 404.
- Strip hop-by-hop headers; never forward the browser's `Cookie` to the backend.
- Enforce request size limit (2 MB uploads, 100 KB JSON).
- Enforce HTTP methods per route.
- Add `X-Request-Id`; never log bodies of auth routes.
- Timeouts: 10 s for JSON, 30 s for uploads; return 504 with a friendly message.

## Auth UX rules
- Passwords: show/hide toggle; never prefilled by the app; `autocomplete` attributes set correctly (`username`, `current-password`, `new-password`, `one-time-code`).
- OTP and reset email are kept in component/session memory only, never in the URL or localStorage.
- Logout clears TanStack Query cache and React state.
- Idle logout is not enforced client-side; the JWT lifetime is the authority.

## Role enforcement
- Middleware gates `/admin` by role claim; server layouts re-verify via `GET /accounts/me/`; the backend is the real authority. Hiding UI is never the only protection.

## Secrets
- No secrets in `NEXT_PUBLIC_*`. `BACKEND_URL` server-only. `.env*` git-ignored except `.env.example`.

## Review checklist before each release
- [ ] CSP has no `unsafe-eval`; inline scripts nonce'd.
- [ ] No `localStorage` use for auth or PII.
- [ ] All user-supplied HTML sanitized.
- [ ] `next` redirect helper used on every post-auth navigation.
- [ ] Error toasts show request ref, not stack traces.
- [ ] `pnpm audit` has no high/critical unresolved issues.
