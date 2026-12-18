/**
 * NULL-only semantics matching Sprint 02 `biodata/services.py`:
 * Any non-null, non-undefined value (including `0`, `false`, and `""`) is treated as populated and locked.
 */
export function isFieldPopulated(value: unknown): boolean {
  return value !== null && value !== undefined;
}

/** A field is editable on the student biodata form only when its stored value is null/undefined. */
export function isFieldEditable(value: unknown): boolean {
  return !isFieldPopulated(value);
}

/**
 * Extract only newly filled fields from `draft` where `current[key]` is null/undefined
 * and `draft[key]` is meaningful (non-null, non-undefined, and not an empty string).
 */
export function pickNullOnlyPayload<T extends object>(
  current: T | null | undefined,
  draft: Partial<T>,
  keys: readonly (keyof T)[],
): Partial<T> {
  const payload: Partial<T> = {};

  for (const key of keys) {
    const existing = current ? current[key] : null;
    if (isFieldPopulated(existing)) {
      continue;
    }
    const candidate = draft[key];
    if (candidate === null || candidate === undefined) {
      continue;
    }
    if (typeof candidate === "string") {
      const trimmed = candidate.trim();
      if (!trimmed) continue;
      payload[key] = trimmed as T[keyof T];
      continue;
    }
    payload[key] = candidate;
  }

  return payload;
}

/** Never send already-masked Aadhaar/PAN strings back to the backend. */
export function isMaskedIdentityValue(value: string | null | undefined): boolean {
  if (!value) return false;
  return /[*X]/i.test(value);
}
