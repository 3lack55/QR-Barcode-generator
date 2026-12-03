// ไอคอน SVG ชุดเดียว เส้นหนา 1.75 สีตาม currentColor
const wrap = (body) =>
  `<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;

export const ICONS = {
  lock: wrap('<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>'),
  trash: wrap('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  valid: wrap('<path d="M5 12.5l4.5 4.5L19 7.5" stroke-width="2.5"/>'),
  format: wrap('<path d="M7 7l10 10M17 7L7 17" stroke-width="2.5"/>'),
  checksum: wrap('<path d="M12 4l9 16H3z"/><path d="M12 10v4.5M12 17.2v.1" stroke-width="2.25"/>'),
  scientific: wrap('<path d="M12 4l9 16H3z"/><path d="M12 10v4.5M12 17.2v.1" stroke-width="2.25"/>'),
  duplicate: wrap('<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" stroke-dasharray="3.2 2.4"/><path d="M18 3.5v3.8h-3.8" stroke-width="2"/>'),
  toolong: wrap('<path d="M7 7l10 10M17 7L7 17" stroke-width="2.5"/>'),
  empty: wrap('<rect x="4.5" y="4.5" width="15" height="15" rx="1.5" stroke-dasharray="2.5 2.5"/>'),
  copy: wrap('<rect x="8.5" y="8.5" width="11" height="11" rx="1.5"/><path d="M15.5 5.5V5A1.5 1.5 0 0 0 14 3.5H5A1.5 1.5 0 0 0 3.5 5v9A1.5 1.5 0 0 0 5 15.5h.5"/>'),
  upload: wrap('<path d="M12 15.5V4.5M7 9l5-5 5 5M5 19.5h14"/>'),
  'map-pin': wrap('<path d="M19 10c0 5-7 10-7 10s-7-5-7-10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.5"/>'),
  'chevron-down': wrap('<path d="m6 9 6 6 6-6"/>'),
  download: wrap('<path d="M12 4v11M7 10.5l5 5 5-5M5 19.5h14"/>'),
  minus: wrap('<path d="M6 12h12"/>'),
  plus: wrap('<path d="M6 12h12M12 6v12"/>'),
  'arrow-up': wrap('<path d="M12 19V5M6 11l6-6 6 6"/>'),
  'arrow-down': wrap('<path d="M12 5v14M6 13l6 6 6-6"/>'),
  info: wrap('<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.1" stroke-width="2.25"/>'),
  logo: wrap('<rect x="3.5" y="3.5" width="7" height="7" rx="1.2"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.2"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.2"/><path d="M14 14v6.5M17.5 14v6.5M20.5 14v6.5" stroke-width="1.9"/>'),
  sample: wrap('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M9.5 9.5v10"/>'),
  header: wrap('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17" stroke-width="2.2"/><path d="M8 7h8" stroke-width="2"/>'),
  sliders: wrap('<path d="M4 7h10M18 7h2M4 12h4M12 12h8M4 17h12M20 17h0"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="17" r="2"/>'),
  settings: wrap('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09c-.66 0-1.25.4-1.51 1z"/>'),
  close: wrap('<path d="M6 6l12 12M18 6L6 18" stroke-width="2"/>'),
  expand: wrap('<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>'),
  collapse: wrap('<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M10 14l-7 7"/>'),
  search: wrap('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.8-3.8"/>'),
  clean: wrap('<path d="M19.5 4.5l-7 7"/><path d="M9.5 9.5l5 5-4 5.5c-.5.7-1.4.8-2.1.4L4.5 18c-.7-.4-.9-1.3-.5-2l5.5-6.5z"/><path d="M7.5 13.5l3 3"/>'),
  undo: wrap('<path d="M9 14L4 9l5-5"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/>'),
};

/** แทน <span data-icon="..."> ใน root ด้วย SVG */
export function hydrateIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((el) => {
    if (!el.firstChild) el.innerHTML = ICONS[el.dataset.icon] || '';
  });
}
