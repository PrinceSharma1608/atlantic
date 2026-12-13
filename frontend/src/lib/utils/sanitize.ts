import DOMPurify from "isomorphic-dompurify";

const ALLOWED_TAGS = [
  "p",
  "br",
  "b",
  "strong",
  "i",
  "em",
  "u",
  "ul",
  "ol",
  "li",
  "a",
  "blockquote",
  "code",
  "pre",
  "h3",
  "h4",
];

const ALLOWED_ATTR = ["href", "target", "rel"];

/** Sanitize API-provided HTML using a strict tag/attribute allowlist. */
export function sanitizeHtml(dirty: string): string {
  const clean = DOMPurify.sanitize(dirty, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOWED_URI_REGEXP: /^(?:https?:|mailto:)/i,
  });

  // Enforce safe link attributes when anchor tags are present.
  return clean.replace(/<a\s+([^>]*href=[^>]*)>/gi, (_match, attrs: string) => {
    const cleaned = attrs
      .replace(/\s*target\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
      .replace(/\s*rel\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
    return `<a ${cleaned.trim()} target="_blank" rel="noopener noreferrer">`;
  });
}

/** Return url only if it uses an explicit http(s) scheme or single-leading-slash relative path. */
export function sanitizeHref(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}
