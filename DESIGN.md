# Design System — QR & Barcode Generator

## Visual Direction
Modern SaaS Data Workbench (Stripe / Linear / Vercel caliber) for high-frequency desktop Excel verification and batch code generation. Full-viewport (`100dvh`) split application shell on desktop (`Top App Bar` + `38% Input Pane | 62% Verification Ledger` + `Sticky Bottom Command Dock`), gracefully stacking `1 → 2 → 3` on narrow viewports (`<= 960px`).

## Color Tokens
Strictly derived from the 5 palette colors (plus neutral `#000000`/`#ffffff` for readable ink and white ledger surface via `color-mix()`):
- `#E3FDFD` (`--ice-mist`) — Main workbench background (`--bg`) and duplicate rule icon badge
- `#CBF1F5` (`--aqua-tint`) — Sub-surfaces (`--surface-sub`), hover states, row count pill, and error badge fill
- `#A6E3E9` (`--aqua-soft`) — Step pill numerals (`1`, `2`, `3`), selected option chips, valid status icon badge & preview tag, brand logo mark icon, and text selection
- `#71C9CE` (`--aqua-primary`) — Base hue for borders, focus and secondary surfaces
- `#F7D488` (`--accent`) — Primary actions, active filters and active segmented controls

## Typography
- **UI & Thai copy**: `'Anuphan', 'Leelawadee UI', 'Noto Sans Thai', system-ui, sans-serif` (self-hosted via `@fontsource/anuphan`)
- **Numbers & input values**: `'Chakra Petch', 'Anuphan', system-ui, sans-serif` (`tabular-nums`, wrapping `.value` cells, self-hosted via `@fontsource/chakra-petch`)
- **Thai diacritic safety**: Body `16px`, table cell `line-height: 1.65`, comfortable vertical padding in pills and rows.

## Core Components
- **Top App Bar (`.topbar`)**: 54px bar with geometric QR/Barcode brand mark (`.brand-mark`) and local-only privacy pill (`.privacy-pill`).
- **Paste Editor (`.paste-box`)**: Full-height flex textarea in left pane; `.gutter` auto-hides when empty and reveals row-synced status numbers on input.
- **Verification Ledger (`.ledger-wrap`)**: Sticky header table filling the right pane; problem rows tinted subtly by severity without thick side borders; empty state features a live-styled preview strip and 2×2 validation rule grid.
- **Bottom Command Dock (`.dock`)**: Full-width action dock uniting segmented controls (`.seg`), interactive toggle chips (`.chip-check`), progress bar (`.progress`), export summary, and primary Cobalt (`สร้างรหัส`) → Emerald (`ดาวน์โหลด Excel`) CTA swap.
