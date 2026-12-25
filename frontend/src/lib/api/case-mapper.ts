function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function snakeToCamelKey(key: string): string {
  return key.replace(/_([a-z0-9])/g, (_, char: string) => char.toUpperCase());
}

function camelToSnakeKey(key: string): string {
  return key.replace(/([A-Z])/g, (char) => `_${char.toLowerCase()}`);
}

/** Recursively transform snake_case API payloads to camelCase for domain components. */
export function toCamelCase<T>(input: unknown): T {
  if (Array.isArray(input)) {
    return input.map((item) => toCamelCase(item)) as unknown as T;
  }
  if (isPlainObject(input)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input)) {
      out[snakeToCamelKey(k)] = k === "answers" && isPlainObject(v) ? v : toCamelCase(v);
    }
    return out as T;
  }
  return input as T;
}

/** Recursively transform camelCase payloads to snake_case for API requests. */
export function toSnakeCase<T>(input: unknown): T {
  if (Array.isArray(input)) {
    return input.map((item) => toSnakeCase(item)) as unknown as T;
  }
  if (isPlainObject(input)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input)) {
      out[camelToSnakeKey(k)] = k === "answers" && isPlainObject(v) ? v : toSnakeCase(v);
    }
    return out as T;
  }
  return input as T;
}
