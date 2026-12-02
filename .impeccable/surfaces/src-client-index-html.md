---
version: 1
slug: "src-client-index-html"
primary_target: "src/client/index.html"
related_targets: []
---

# Surface: main generator screen (src/client/index.html)

Mode: Operate. Audience: Thai office staff, mixed occasional and daily users, desktop beside Excel. Task: paste ID column → see every row checked → (phase 2/3) generate codes and download .xlsx. Constraints: Apps Script iframe, single bundled file, no external requests for data, Thai copy, statuses never color-only.

## Direction contract

THESIS: Every ID is printed like the serial on a Thai lottery ticket: big boxed digit groups (1-4-5-2-1), a perforated stub carrying the status mark. Refuses the default SaaS card dashboard with a blue primary button and a plain grey table.

OWN-WORLD: Pale lilac security paper (#f6f3fb) with indigo ink (#2b2f6b); fine lilac guilloche only in the header strip; serial digits in a square ticket face (Chakra Petch) inside 1px boxed cells; UI text in Anuphan; dashed perforation rule between row body and stub; status marks are drawn SVG stamps: solid green check (valid), red cross (format), amber triangle (checksum/scientific), dashed indigo loop (duplicate). One type size across table cells, rank by weight (raise from timetable). State by mark shape, not hue alone (raise from emission rail). All rules 1px, no box inside box (raise from centre rail). Code previews reflow in whole cells (raise from character catalog).

STORY: The user pastes from Excel, immediately sees how many IDs are good and which ones are wrong and why (in Thai, with the fix), and trusts that nothing left the computer.

FIRST VIEWPORT: Header strip with guilloche, app name left, privacy promise right. Two columns below: left 2/5 the paste sheet (large textarea, column picker, header toggle, sample-data and clear actions); right 3/5 the result ledger: summary counts as filter tabs on top, then serial-ticket rows. Empty right side teaches the flow and offers sample data. Primary action is pasting itself (auto-check, no button needed).

FORM: Security-print / lottery ticket world, candidate 6 of my grounded list (assigned). seed: none (unavailable)

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
