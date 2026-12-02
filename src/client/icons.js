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
  download: wrap('<path d="M12 4v11M7 10.5l5 5 5-5M5 19.5h14"/>'),
  info: wrap('<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.1" stroke-width="2.25"/>'),
};

/** แทน <span data-icon="..."> ใน root ด้วย SVG */
export function hydrateIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((el) => {
    if (!el.firstChild) el.innerHTML = ICONS[el.dataset.icon] || '';
  });
}
