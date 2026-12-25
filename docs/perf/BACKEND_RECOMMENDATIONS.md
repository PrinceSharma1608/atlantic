# Backend Performance Recommendations (Django + Railway + Neon)

> **Note:** Per project ownership, backend files were **not** edited directly. All recommended changes are provided as ready-to-apply patches in [`docs/perf/backend-patches/`](./backend-patches/).

---

## 1. Enable `GZipMiddleware` & Cache-Control on Catalog Endpoints
- **Patches:** [`0001-settings-gzip-neon-cache.patch`](./backend-patches/0001-settings-gzip-neon-cache.patch), [`0002-biodata-cache-control.patch`](./backend-patches/0002-biodata-cache-control.patch)
- **Problem:** `atlan/settings.py` omits `GZipMiddleware`, so large JSON responses (`/api/placement/jobs/`, `/api/dash/tpo/`, `/api/tpo/jobs/*/applicants/`) are sent uncompressed over the wire. Additionally, `Degrees` and `Programs` in `biodata/views.py` return no `Cache-Control` headers.
- **Evidence:** `requirements.txt` + `atlan/settings.py` inspection shows only `SecurityMiddleware` through `WhiteNoiseMiddleware`; `biodata/views.py` lines 231–254 omit `headers={"Cache-Control": ...}`.
- **Expected Gain:** 65–80% smaller JSON transfer sizes over Railway→Vercel BFF and 0 ms repeated catalog fetches.

## 2. Database Indexes on Filtered & Ordered Columns
- **Patch:** [`0003-db-indexes.sql`](./backend-patches/0003-db-indexes.sql)
- **Problem:** `database/models.py` defines no explicit `Meta.indexes` on `job_postings`, `job_applications`, `student_placements`, `biodata_change_requests`, or `students`. Queries filtering by `(status, created_at)`, `(reg_no, applied_at)`, `(job_id, status)`, and `(reg_no, status)` fall back to sequential scans or expensive sorts as tables grow.
- **Evidence:** `grep "indexes =" database/models.py` returned 0 matches across all 30 models; `placements/services.py:552` filters `status__in=...` + `order_by("-created_at", "-job_id")`, and `placements/services.py:864` filters `reg_no_id` + `order_by("-applied_at", "-application_id")`.
- **Expected Gain:** Sub-5 ms index scans on job lists, applicant grids, and student application history even at 10,000+ rows.

## 3. Neon Connection Pooling & Cold-Start Mitigation
- **Patch:** [`0001-settings-gzip-neon-cache.patch`](./backend-patches/0001-settings-gzip-neon-cache.patch)
- **Problem:** First idle request to `$BACKEND_URL/api/biodata/degrees/` took **1,009 ms** (vs ~135–155 ms warm), indicating Neon compute scale-to-zero / cold connection overhead. Also, `PgBouncer` (`-pooler` endpoint) in transaction-pooling mode requires `DISABLE_SERVER_SIDE_CURSORS = True`.
- **Exact Change:**
  1. Ensure `NEON_DATABASE_URL` uses the `-pooler` hostname.
  2. Keep `conn_max_age=60` and `conn_health_checks=True`, and add `DATABASES["default"]["DISABLE_SERVER_SIDE_CURSORS"] = True`.
  3. Disable Neon scale-to-zero in production (or ping `/api/health/` every 4 minutes via a lightweight cron).
- **Expected Gain:** Eliminates ~400–850 ms cold-start spikes and prevents `InvalidCursorName` errors under PgBouncer.

## 4. Gunicorn Worker & Keep-Alive Tuning for Railway
- **Patch:** [`0004-gunicorn-Procfile.patch`](./backend-patches/0004-gunicorn-Procfile.patch)
- **Problem:** Default sync Gunicorn workers block on Neon I/O and don't reuse TCP connections cleanly across bursts.
- **Exact Change:** Use `--workers 2 --threads 4 --worker-class gthread --preload --keep-alive 5 --timeout 30 --max-requests 1000 --max-requests-jitter 100`.
- **Expected Gain:** 8 concurrent in-flight requests within ~350–450 MB RAM, lower memory via `--preload` copy-on-write, and TCP keep-alive reuse with the Vercel BFF.

## 5. N+1 / Full-Table Scans, Pagination, & Short-TTL Dashboard Cache
- **Patch:** [`0005-pagination-and-dashboard-cache.patch`](./backend-patches/0005-pagination-and-dashboard-cache.patch)
- **Problem:**
  - `dash/services.py` (`get_tpo_dashboard`) loads `StudentAcademics.objects.all()`, `Students.objects.filter(is_active=True)`, and `JobPostings.objects.all()` into Python memory (`8` `.objects.` queries in `dash/services.py`). Use DB-level `.aggregate()` / `.values()` / `.count()` instead of full-table Python iteration.
  - `biodata/views.py` (`StudentAPIView.initial`) runs `student_exists(self.reg_no)` before every biodata view even when the view immediately queries `Students` again (1 extra DB round-trip per biodata request).
  - `placements/services.py` (`get_all_jobs`, `get_my_applications`) returns unbounded lists without `limit`/`offset`.
- **Exact Change:** Add optional `limit`/`offset` slicing (defaulting to existing behavior when omitted so API contracts stay backward-compatible) and a 20s per-user `cache.get`/`cache.set` on `StudentDashboard` (invalidated on biodata/application writes).
- **Expected Gain:** ~50–70% lower p95 latency on `/api/dash/student/` and `/api/dash/tpo/` and bounded memory/payloads as placement drives scale.
