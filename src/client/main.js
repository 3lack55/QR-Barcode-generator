import './fonts.css';
import './styles.css';
import { parseTable, guessIdColumn, hasHeaderRow } from './parser.js';
import { validateIds, STATUS } from './validator.js';
import { describeStatus } from './messages.js';
import { ICONS, hydrateIcons } from './icons.js';
import { sampleText } from './sample.js';

const MAX_ROWS = 2000;
const GROUPS = [1, 4, 5, 2, 1]; // รูปแบบเลขบัตร 1-2345-67890-12-3

const $ = (id) => document.getElementById(id);
const el = {
  paste: $('paste'),
  count: $('paste-count'),
  sample: $('btn-sample'),
  clear: $('btn-clear'),
  options: $('options'),
  fieldColumn: $('field-column'),
  idColumn: $('id-column'),
  hasHeader: $('has-header'),
  empty: $('empty'),
  result: $('result'),
  alerts: $('alerts'),
  breakdown: $('breakdown'),
  rows: $('rows'),
  thExtra: $('th-extra'),
  filterEmpty: $('filter-empty'),
  filters: document.querySelectorAll('.filter'),
};

const state = {
  table: [], // ทุกแถวที่วาง (รวมหัวตาราง)
  idCol: 0,
  hasHeader: false,
  filter: 'all',
  results: [],
  undoText: null,
};

const fmt = (n) => n.toLocaleString('th-TH');
const colLetter = (i) => {
  let s = '';
  for (i += 1; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
  return s;
};
const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ---------- อ่านข้อมูล ----------

/** fresh = ข้อมูลชุดใหม่ (วาง/ตัวอย่าง) → ตรวจหาคอลัมน์และหัวตารางใหม่ */
function readInput({ fresh = false } = {}) {
  state.table = parseTable(el.paste.value);
  const width = state.table[0]?.length ?? 0;
  if (fresh || state.idCol >= width) {
    state.idCol = guessIdColumn(state.table);
    state.hasHeader = hasHeaderRow(state.table, state.idCol);
  }
  validate();
  renderOptions();
  render();
}

function dataRows() {
  return (state.hasHeader ? state.table.slice(1) : state.table).slice(0, MAX_ROWS);
}

function totalDataRows() {
  return Math.max(0, state.table.length - (state.hasHeader ? 1 : 0));
}

function validate() {
  state.results = validateIds(dataRows().map((r) => r[state.idCol]));
}

// ---------- แสดงผล ----------

function renderOptions() {
  const width = state.table[0]?.length ?? 0;
  el.options.hidden = width === 0;
  el.fieldColumn.hidden = width < 2;
  el.hasHeader.checked = state.hasHeader;

  const head = state.table[0] || [];
  const sampleRow = state.table[state.hasHeader ? 1 : 0] || [];
  el.idColumn.innerHTML = head
    .map((_, c) => {
      const hint = state.hasHeader ? head[c] : sampleRow[c];
      const text = hint ? `คอลัมน์ ${colLetter(c)}: ${hint.slice(0, 24)}` : `คอลัมน์ ${colLetter(c)}`;
      return `<option value="${c}">${escapeHtml(text)}</option>`;
    })
    .join('');
  el.idColumn.value = String(state.idCol);
}

function serialHtml(r) {
  if (r.status === STATUS.EMPTY) return '<span class="serial serial--none">ว่าง</span>';
  if (r.status === STATUS.SCIENTIFIC) return `<span class="serial serial--raw">${escapeHtml(r.raw)}</span>`;

  // เลขบัตรทุกแบบ (รวมที่ผิดรูปแบบ) แสดงในช่อง 1-4-5-2-1:
  // หลักที่ขาด = ช่องว่างเส้นประ, ตัวอักษรที่ไม่ใช่เลขหรือหลักที่เกิน = ช่องที่ถูกทำเครื่องหมาย
  const chars = [...r.id];
  const slots = Math.max(13, chars.length);
  const cell = (i) => {
    const ch = chars[i];
    if (ch === undefined) return '<span class="cell cell--missing"></span>';
    let cls = 'cell';
    if (r.status === STATUS.CHECKSUM && i === 12) cls += ' cell--check';
    else if (!/\d/.test(ch) || i >= 13) cls += ' cell--bad';
    return `<span class="${cls}">${escapeHtml(ch)}</span>`;
  };
  const groups = [];
  let i = 0;
  for (const len of GROUPS) {
    const cells = [];
    for (let k = 0; k < len; k++, i++) cells.push(cell(i));
    groups.push(cells);
  }
  if (slots > 13) groups.push(Array.from({ length: slots - 13 }, (_, k) => cell(13 + k)));
  const html = groups.map((c) => `<span class="group">${c.join('')}</span>`).join('');
  return `<span class="serial" aria-label="${escapeHtml(r.raw)}">${html}</span>`;
}

function rowHtml(r, index, source, extraCols) {
  const d = describeStatus(r);
  const extra = extraCols.map((c) => escapeHtml(source[c])).filter(Boolean).join(' ');
  const ok = r.status === STATUS.VALID;
  return `<tr class="row row--${r.status}${ok ? '' : ' row--problem'}">
    <td class="ledger__no">${index + 1}</td>
    <td class="ledger__serial">${serialHtml(r)}</td>
    ${extraCols.length ? `<td class="ledger__extra">${extra}</td>` : ''}
    <td class="ledger__stub">
      <span class="stub">
        <span class="mark mark--${r.status}">${ICONS[r.status]}</span>
        <span class="stub__text"><b>${escapeHtml(d.label)}</b>${d.detail ? `<small>${escapeHtml(d.detail)}</small>` : ''}</span>
      </span>
    </td>
  </tr>`;
}

function renderAlerts(counts) {
  const parts = [];
  const total = totalDataRows();
  if (total > MAX_ROWS) {
    parts.push(alertHtml('checksum', `วางได้สูงสุด ${fmt(MAX_ROWS)} แถวต่อครั้ง`,
      `ตอนนี้มี ${fmt(total)} แถว ระบบตรวจเฉพาะ ${fmt(MAX_ROWS)} แถวแรก แบ่งข้อมูลที่เหลือไปทำรอบถัดไป`));
  }
  if (counts[STATUS.SCIENTIFIC]) {
    parts.push(alertHtml('checksum', `Excel แปลงเลขบัตร ${fmt(counts[STATUS.SCIENTIFIC])} แถวเป็นรูปแบบ 1.23457E+12`,
      'เลขแบบนี้ถูกปัดเศษไปแล้ว กู้คืนไม่ได้ วิธีแก้: ใน Excel เลือกคอลัมน์เลขบัตร คลิกขวา > จัดรูปแบบเซลล์ > ข้อความ (Text) พิมพ์หรือวางเลขเดิมใหม่ แล้ว copy มาวางที่นี่อีกครั้ง'));
  }
  el.alerts.innerHTML = parts.join('');
}

function alertHtml(kind, title, body) {
  return `<div class="alert" role="status"><span class="mark mark--${kind}">${ICONS[kind]}</span><div><b>${escapeHtml(title)}</b><p>${escapeHtml(body)}</p></div></div>`;
}

function render() {
  const has = state.table.length > 0;
  el.empty.hidden = has;
  el.result.hidden = !has;
  el.clear.hidden = !has && state.undoText === null;
  if (state.undoText !== null && !has) {
    el.clear.innerHTML = 'เลิกทำการล้าง';
  } else {
    el.clear.innerHTML = `<span class="icon">${ICONS.trash}</span>ล้างข้อมูล`;
  }

  const total = totalDataRows();
  el.count.textContent = has
    ? `${fmt(total)} แถว${state.hasHeader ? ' (ไม่นับหัวตาราง)' : ''}`
    : 'ยังไม่มีข้อมูล';
  if (!has) return;

  const counts = {};
  for (const r of state.results) counts[r.status] = (counts[r.status] || 0) + 1;
  const valid = counts[STATUS.VALID] || 0;
  const problem = state.results.length - valid;
  $('count-all').textContent = fmt(state.results.length);
  $('count-valid').textContent = fmt(valid);
  $('count-problem').textContent = fmt(problem);

  const order = [STATUS.FORMAT, STATUS.CHECKSUM, STATUS.DUPLICATE, STATUS.SCIENTIFIC, STATUS.EMPTY];
  const names = {
    [STATUS.FORMAT]: 'รูปแบบผิด',
    [STATUS.CHECKSUM]: 'เลขตรวจสอบไม่ตรง',
    [STATUS.DUPLICATE]: 'ซ้ำ',
    [STATUS.SCIENTIFIC]: 'ถูก Excel แปลงเป็น E+12',
    [STATUS.EMPTY]: 'ไม่มีเลขบัตร',
  };
  el.breakdown.innerHTML = problem
    ? order
        .filter((s) => counts[s])
        .map((s) => `<span class="tally tally--${s}"><span class="mark mark--${s}">${ICONS[s]}</span>${names[s]} ${fmt(counts[s])}</span>`)
        .join('')
    : valid
      ? `<span class="tally tally--valid"><span class="mark mark--valid">${ICONS.valid}</span>ทุกแถวถูกต้อง</span>`
      : '';

  renderAlerts(counts);

  const extraCols = (state.table[0] || []).map((_, c) => c).filter((c) => c !== state.idCol);
  el.thExtra.hidden = extraCols.length === 0;
  el.thExtra.textContent =
    state.hasHeader && extraCols.length
      ? extraCols.map((c) => state.table[0][c]).filter(Boolean).join(' / ') || 'ข้อมูลอื่น'
      : 'ข้อมูลอื่น';

  const source = dataRows();
  el.rows.innerHTML = state.results.map((r, i) => rowHtml(r, i, source[i], extraCols)).join('');
  applyFilter();
}

function applyFilter() {
  el.rows.dataset.filter = state.filter;
  el.filters.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.filter === state.filter)));
  const valid = state.results.filter((r) => r.status === STATUS.VALID).length;
  const shown = state.filter === 'all' ? state.results.length : state.filter === 'valid' ? valid : state.results.length - valid;
  el.filterEmpty.hidden = shown > 0;
  el.filterEmpty.textContent = state.filter === 'problem' ? 'ไม่มีรายการที่ต้องแก้ไข' : 'ยังไม่มีเลขบัตรที่ถูกต้อง';
}

// ---------- เหตุการณ์ ----------

let timer;
el.paste.addEventListener('input', (e) => {
  clearTimeout(timer);
  state.undoText = null;
  const fresh = e.inputType === 'insertFromPaste' || state.table.length === 0;
  // วางข้อมูล = ตรวจทันที, พิมพ์แก้ = รอให้หยุดพิมพ์ก่อน
  if (e.inputType === 'insertFromPaste') readInput({ fresh });
  else timer = setTimeout(() => readInput({ fresh }), 250);
});

el.idColumn.addEventListener('change', () => {
  state.idCol = Number(el.idColumn.value);
  state.hasHeader = hasHeaderRow(state.table, state.idCol) || state.hasHeader;
  validate();
  renderOptions();
  render();
});

el.hasHeader.addEventListener('change', () => {
  state.hasHeader = el.hasHeader.checked;
  validate();
  renderOptions();
  render();
});

el.filters.forEach((b) =>
  b.addEventListener('click', () => {
    state.filter = b.dataset.filter;
    applyFilter();
  }),
);

function loadSample() {
  el.paste.value = sampleText();
  state.undoText = null;
  state.filter = 'all';
  readInput({ fresh: true });
}
el.sample.addEventListener('click', loadSample);
$('btn-sample-empty').addEventListener('click', loadSample);

el.clear.addEventListener('click', () => {
  if (state.undoText !== null && !el.paste.value) {
    el.paste.value = state.undoText;
    state.undoText = null;
    readInput({ fresh: true });
  } else {
    state.undoText = el.paste.value;
    el.paste.value = '';
    state.filter = 'all';
    readInput();
  }
  el.paste.focus();
});

// ---------- เริ่มต้น ----------
hydrateIcons();
render();
el.paste.focus();
