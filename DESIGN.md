# Design System — QR & Barcode Generator

## Visual Direction
A calm data workbench for checking pasted Excel data and generating codes in batches. On desktop it fills the viewport (`.app`, `100dvh`): a top bar above a split workbench (`.workbench`, input pane `minmax(340px, 38%)` | results pane). Before any data is entered, the workbench shows a single centered paste area (`.workbench.is-intro`). At `max-width: 960px` the panes stack in step order 1 → 2. Settings live in a slide-over drawer rather than on the page.

## Color Tokens (`:root` in `src/client/styles.css`)
Near-white ground and slate ink, with one purple accent. Color is used only for actions, selection and status.

| Token | Value | Use |
|---|---|---|
| `--bg` | `#f8f9fb` | Page background |
| `--sheet` | `#ffffff` | Panes, table, top bar, drawer |
| `--surface-sub` | `#f3f4f6` | Sub-surfaces |
| `--hover` | `#f1f5f9` | Hover states |
| `--ink` / `--ink-2` / `--ink-3` | `#0f172a` / `#475569` / `#64748b` | Text: primary / secondary / muted |
| `--rule` / `--rule-strong` | `#e5e7eb` / `#d1d5db` | Borders and dividers |
| `--accent` | `#5b42b0` | Primary buttons (`สร้างรหัส`, `ดาวน์โหลด Excel`), active filters, selected options |
| `--accent-hover` / `--accent-active` | `#50369d` / `#412982` | Accent hover and pressed states |
| `--accent-soft` / `--accent-border` | `#f3effc` / `#d5c7f2` | Soft accent fills and borders (chips, header toggle) |
| `--danger` / `--danger-soft` | `#b91c1c` / `#fef2f2` | Errors, for example values Excel turned into E+ |

Valid and duplicate rows use muted ink rather than green or orange.

Radii: `--r-sm` 6px, `--r` 8px, `--r-lg` 10px. Shadows: `--shadow-xs` on controls. `--shadow-dock` is used only by the `.dock` style, and no element in the current HTML uses `.dock` (the actions sit in the top bar's `.dock__buttons`).

## Typography
- **UI and Thai copy** (`--font-ui`): `'Anuphan', 'Leelawadee UI', 'Noto Sans Thai', system-ui, sans-serif`, self-hosted via `@fontsource/anuphan`.
- **Numbers and values** (`--font-num`): `'Chakra Petch', 'Anuphan', system-ui, sans-serif`, self-hosted via `@fontsource/chakra-petch`. Used for the paste editor, gutter, row numbers and values.
- **Thai diacritics**: keep generous line height and vertical padding in rows and pills.

## Core Components
- **Top bar (`.topbar`)**: at least 54px tall, translucent with a blur where supported. Holds the brand mark (`.brand-mark`, also a home button) and the action area (`.dock__buttons`): the `ตั้งค่า` button with a summary badge, then `สร้างรหัส`, which becomes `ดาวน์โหลด Excel` once codes are generated. Both use the accent color.
- **Input pane (`.pane--input`)**:
  - A header-row toggle, a column picker, and a toolbar: import, find and replace (Ctrl+F), tidy spaces and remove blank lines, expand to full screen, clear.
  - The paste editor (`.paste-box`) with a row-number gutter (`.gutter`) that is colored by status and marks the header row.
  - An editor status line (`.editor-status`).
  - The pane can expand to fill the workbench (`.is-expanded`).
- **Results pane (`.pane--result`)**:
  - Filters `ทั้งหมด`, `พร้อมสร้าง`, `ต้องแก้ไข`, plus a button to copy the rows that need fixing.
  - Alerts and a status breakdown.
  - A sticky-header table (`.ledger-wrap`) that becomes cards on small screens.
  - Pagination (`.ledger-pagination`): 500 rows per page on desktop, 15 cards per page on mobile.
  - Up and down jump buttons (`.page-jumps`).
- **Settings drawer (`.drawer`)**: slides over from the side with a backdrop. Sections cover code type, size, barcode text and masking, duplicate skipping, extra columns, and splitting the download into several files (a switch plus a file-count row, `.split-count`) zipped into one `.zip`. The chosen settings are remembered in `localStorage`; pasted data is never stored.
- **Dialogs**:
  - `.generation-dialog`: progress for batch generation, including which 1,000-row batch is running, with a cancel button.
  - `.viewer`: shows a code at full size.
  - `.find-modal`: find and replace, with a preview of the changes.

## Responsive and Input
- Breakpoints: 960px (panes stack), 740px, 640px (table becomes cards, 16px inputs), 480px, 380px, and `max-height: 500px`.
- `pointer: coarse`: larger touch targets.
- Animation runs only under `prefers-reduced-motion: no-preference`, and is turned off under `reduce`.
