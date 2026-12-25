# Staff signup and first login

Run [staff_onboarding.sql](../database/staff_onboarding.sql) once against the existing PostgreSQL schema before deploying the API. The script preserves existing assignments and normalizes legacy uppercase values. The Django `Tpo` model is unmanaged.

1. Send `POST /api/accounts/signup/` with `email` ending in `@jaipur.manipal.edu` and an optional `name`. Signup ignores any supplied role and emails a temporary password.
2. Send `POST /api/accounts/login/` with `email` and `password`. If `password_change_required` is true, use the returned `password_change_token` with `new_password` at `POST /api/accounts/change-password/`.
3. When either response has `role_selection_required: true`, show the choices in `available_roles`. The response includes a `role_selection_token` valid for 600 seconds. If it expires, log in again with the new password. An OTP password reset also leads to this step on the next login.
4. Send the choice to `POST /api/accounts/select-role/` as JSON without a bearer token.

```json
{
  "role_selection_token": "<token from step 3>",
  "role": "HOD"
}
```

Allowed choices are `TPO`, `HOD`, and `Admin`. The API stores `HOD` as `HoD` in PostgreSQL. Selection takes effect immediately without approval. Anyone who controls a Jaipur mailbox can select any of the three roles, including Admin. Selection is permanent through this endpoint.

Success returns HTTP 200 with an access `token`, `role: "tpo"`, `staff_role` set to the chosen value, and `role_selection_required: false`. The JWT also carries `staff_role`. Only TPO has access to the existing placement management and TPO dashboard endpoints. Missing fields and unsupported choices return 400. Invalid, expired or already used selection tokens return 403.
