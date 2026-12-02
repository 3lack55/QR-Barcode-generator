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
  duplicate: wrap('<rect x="8" y="8" width="12" height="12" rx="1.5" stroke-dasharray="3 2.2"/><path d="M16 5H5.5A1.5 1.5 0 0 0 4 6.5V16"/>'),
  empty: wrap('<rect x="4.5" y="4.5" width="15" height="15" rx="1.5" stroke-dasharray="2.5 2.5"/>'),
  info: wrap('<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.1" stroke-width="2.25"/>'),
};

/** แทน <span data-icon="..."> ใน root ด้วย SVG */
export function hydrateIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((el) => {
    if (!el.firstChild) el.innerHTML = ICONS[el.dataset.icon] || '';
  });
}
