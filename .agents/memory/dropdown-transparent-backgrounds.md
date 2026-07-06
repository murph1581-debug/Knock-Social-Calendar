---
name: Dropdown/popover transparent backgrounds
description: Why dropdowns kept rendering transparent and the rule for any new list/menu/popover UI
---

# Dropdown/popover transparent backgrounds

**Rule:** Never ship a dropdown, select menu, popover, or any floating list with a transparent background. Every SelectContent / DropdownMenuContent / PopoverContent must render on an opaque surface in both light and dark mode.

**Why:** The user had to report transparent dropdowns repeatedly. Root cause (fixed July 2026): `tailwind.config.ts` maps `bg-popover`/`bg-card` to `--popover`/`--card` CSS variables, but `client/src/index.css` never defined them, so shadcn's default `bg-popover` resolved to transparent. Earlier fixes patched individual components with `bg-white dark:bg-gray-900` instead of fixing the variables.

**How to apply:**
- The variables `--popover`, `--popover-foreground`, `--popover-border`, `--card`, `--card-foreground`, `--card-border` are now defined in `:root` and `.dark` in index.css — do not remove them.
- When adding any new floating UI, visually confirm it has an opaque background over busy content in both themes.
- If a theme/CSS refactor replaces index.css, re-check that every variable referenced by tailwind.config.ts colors is actually defined — missing ones silently render transparent.
