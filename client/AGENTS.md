<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:ui-agent-rules -->
## UI Components — shadcn/ui

- Always prioritize existing shadcn/ui components when building or modifying user interfaces.
- Before creating a custom UI component, check whether an equivalent shadcn/ui component already exists.
- Use shadcn/ui components instead of native HTML elements where an appropriate equivalent is available, such as `Button`, `Input`, `Label`, `Select`, `Checkbox`, and `Textarea`.
- Use shadcn/ui components for dialogs, dropdown menus, tooltips, tables, cards, tabs, skeletons, and other common UI patterns instead of implementing them from scratch.
- Import components from the project's existing `components/ui` directory.
- If a required shadcn/ui component is missing, install it using the shadcn CLI rather than recreating it manually.
- Preserve existing component customizations, accessibility features, theme support, and design consistency.
- Avoid modifying shared shadcn/ui component implementations unless the changes are genuinely required across the application.
- Create custom components only when no suitable shadcn/ui component exists or when application-specific functionality is required.
- Prefer composing existing shadcn/ui components over building new UI primitives.
- When modifying existing UI code, replace native HTML controls and custom UI primitives with suitable shadcn/ui equivalents where practical, without introducing behavioral regressions.
- Do not force the use of shadcn/ui components where standard semantic HTML elements are more appropriate.
<!-- END:ui-agent-rules -->