# 05 · Design System

Identity carried over from the legacy Kite portal: warm orange primary, cream surfaces (light), deep navy surfaces (dark), large rounded cards, left sidebar on desktop. Improved contrast, consistent spacing, real empty states.

Values below are starting points sampled from the current site's screenshots; tune against the live site before finalizing.

## Tokens (`src/styles/tokens.css`)

```css
:root {
  /* brand */
  --primary: 27 62% 48%;            /* ≈ #C8742B */
  --primary-foreground: 0 0% 100%;
  --primary-soft: 27 70% 94%;       /* tinted icon chips */

  /* surfaces */
  --background: 30 33% 97%;         /* cream page bg */
  --surface: 40 60% 99%;            /* cards */
  --sidebar: 40 60% 99%;
  --border: 30 20% 88%;

  /* text */
  --foreground: 25 35% 12%;         /* near-black brown */
  --muted-foreground: 25 12% 38%;   /* ≥ 4.5:1 on surface (raise if tests fail) */

  /* status */
  --success: 142 55% 32%;  --success-soft: 142 50% 94%;
  --warning: 38 92% 40%;   --warning-soft: 45 100% 93%;
  --danger: 0 70% 45%;     --danger-soft: 0 80% 96%;
  --info: 214 75% 45%;     --info-soft: 214 90% 95%;

  --radius-sm: 10px; --radius-md: 16px; --radius-lg: 24px; --radius-pill: 999px;
  --shadow-card: 0 1px 2px hsl(25 30% 20% / .06), 0 8px 24px hsl(25 30% 20% / .06);
}

[data-theme="dark"] {
  --primary: 28 70% 56%;
  --background: 222 30% 7%;
  --surface: 222 26% 10%;
  --sidebar: 222 28% 9%;
  --border: 222 18% 18%;
  --foreground: 30 20% 94%;
  --muted-foreground: 220 10% 68%;
  --success: 142 50% 55%; --warning: 40 90% 60%; --danger: 0 80% 66%; --info: 214 85% 68%;
}
```
Theme: respects system preference by default, toggle persisted; set `data-theme` before paint to avoid a flash.

## Typography
- One variable sans (e.g., Inter or Plus Jakarta Sans via `next/font`), no layout shift.
- Scale: display 32/40, h1 28/36, h2 22/30, h3 18/26, body 15/24, small 13/20, micro 12/16.
- `font-variant-numeric: tabular-nums` for CGPA, CTC, dates.
- Mobile: h1 drops to 24/32; body stays 15 (never below 14).

## Spacing and layout
- 4 px base grid. Page padding: 16 px (mobile), 24 px (tablet), 32 px (desktop). Content max-width 1200 px (admin tables 1440 px).
- Card padding 20–24 px desktop, 16 px mobile.
- Sidebar width 264 px (collapsed rail 72 px).

## Components and their desktop / mobile behavior

| Component | Desktop | Mobile |
|---|---|---|
| AppShell | Sidebar (collapsible) + TopBar | TopBar (logo, bell, avatar) + BottomNav |
| Navigation items (student) | Home, Notifications, Announcements, Jobs, My Profile, My Offers (+ Applications, Calendar, Help) | BottomNav: Home, Jobs, Applications, Alerts, Profile; "More" sheet: Announcements, Offers, Calendar, Help, Theme, Log out |
| StatCard | 4 in a row | 2 × 2 grid |
| DataTable | Sortable columns, sticky header, row actions | Card list generated from the same column config |
| Dialog | Centered, max-w 480–640 | Bottom sheet with drag handle, full-width actions |
| Filter bar | Inline chips + search | Search + "Filters" button opening a sheet; active filter count badge |
| Toast | Top-right | Top, above content, safe-area aware |
| Form actions | Right-aligned | Sticky bottom bar above the BottomNav |
| StageTimeline | Horizontal stepper | Vertical stepper |
| Job master-detail | Two panes | List → detail route |
| Resume card | Row with icons and menu | Card with menu in a sheet |

Required states for every data component: loading (skeleton matching final layout), empty (icon, one-line reason, **primary action**), error (message, retry, request ref), populated.

## Motion (Framer Motion)
- Spring: `{ type: "spring", stiffness: 100, damping: 20 }`.
- Page enter: `fadeUp` (y: 8 → 0, opacity 0 → 1).
- Lists and card grids: `staggerChildren: 0.06`, `delayChildren: 0.05`.
- Buttons/cards/nav items: `whileHover={{ y: -2 }}` (pointer devices only) and `whileTap={{ scale: 0.97 }}`.
- Drawers/sheets/dialogs/dropdowns/toasts: `AnimatePresence` + defined `exit`.
- Theme switch: 150 ms color transition, no motion.
- Reduced motion: transforms removed, opacity-only fades.

## Iconography
Lucide, 20 px default, 1.75 stroke. Every icon-only button has `aria-label` and a tooltip on desktop (long-press label not required on mobile).

## Accessibility baselines
- Contrast AA in both themes (automated check in CI via axe).
- Focus ring: 2 px primary + 2 px offset, always visible on keyboard focus.
- Minimum touch target 44 × 44 px.
- Form errors announced with `aria-live="polite"`, fields use `aria-invalid` and `aria-describedby`.
- Status is never color-only (icon + text).

## Status vocabulary
| Status | Color | Icon |
|---|---|---|
| open / enrolled / selected / done | success | check-circle |
| upcoming / in_process / pending | warning | clock |
| closed / rejected / failed | danger | x-circle |
| shortlisted / applied / info | info | info |
| withdrawn / expired | neutral | minus-circle |

## Tone of copy
Direct, kind, specific. "Needs CGPA ≥ 7.5 (yours: 7.2)" over "Not eligible". Empty states state the reason and the next step ("No drives yet. We'll notify you when one opens.").
