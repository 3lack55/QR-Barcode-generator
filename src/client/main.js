import './fonts.css';
import './styles.css';
import { parseTable, guessIdColumn, hasHeaderRow, lineLabels } from './parser.js';
import { validateIds, STATUS } from './validator.js';
import { describeStatus } from './messages.js';
import { ICONS, hydrateIcons } from './icons.js';
import { PRESETS, selectTargets, formatId } from './codes.js';
import { generateAll } from './generator.js';
import { exportRows, buildWorkbook, workbookBlob, exportFileName } from './exporter.js';
import { saveAs } from 'file-saver';
import { problemsTsv } from './report.js';

const MAX_ROWS = 2000;
const GROUPS = [1, 4, 5, 2, 1]; // รูปแบบเลขบัตร 1-2345-67890-12-3

const $ = (id) => document.getElementById(id);
const el = {
  paste: $('paste'),
  gutter: $('gutter'),
  count: $('paste-count'),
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
  thSerial: $('th-serial'),
  filterEmpty: $('filter-empty'),
  filters: document.querySelectorAll('.filter'),
  thCodes: $('th-codes'),
  showText: $('show-text'),
  mask: $('mask'),
  wrapShowText: $('wrap-show-text'),
  wrapMask: $('wrap-mask'),
  wrapSkip: $('wrap-skip'),
  skip: $('skip'),
  skipText: $('skip-text'),
  generate: $('btn-generate'),
  download: $('btn-download'),
  downloadText: $('download-text'),
  wrapIncludeExtra: $('wrap-include-extra'),
  includeExtra: $('include-extra'),
  includeExtraText: $('include-extra-text'),
  cancel: $('btn-cancel'),
  progress: $('progress'),
  progressFill: $('progress-fill'),
  // ข้อความใต้ปุ่มเป็นตัวเลือก: ถ้าลบออกจาก HTML ให้เขียนลง element ลอยแทน หน้าเว็บจะไม่พัง
  note: $('generate-note') || document.createElement('p'),
  viewer: $('viewer'),
  viewerTitle: $('viewer-title'),
  viewerBody: $('viewer-body'),
};

const state = {
  table: [], // ทุกแถวที่วาง (รวมหัวตาราง)
  idCol: 0,
  hasHeader: false,
  filter: 'all',
  results: [],
  undoText: null,
  confirmed: new Set(), // เลขที่ไม่ผ่านสูตรตรวจ แต่ผู้ใช้ยืนยันว่าถูกตามต้นฉบับ
  codes: null, // Map<index, {qr?, barcode?}> หลังกดสร้าง
  codesFor: null, // การตั้งค่าที่ใช้สร้าง codes ชุดนี้
  job: null, // { cancelled } ระหว่างกำลังสร้าง
  exporting: false,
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
  if (fresh) state.confirmed.clear(); // ข้อมูลชุดใหม่ ต้องยืนยันใหม่
  validate();
  renderOptions();
  render();
  renderGutter();
}

// เลขแถวข้างกล่องวางข้อมูล: ตรงกับเลข "แถว" ในตาราง และมีสีตามสถานะของแถวนั้น
function renderGutter() {
  const labels = lineLabels(el.paste.value, state.hasHeader);
  el.gutter.innerHTML = labels
    .map((label) => {
      if (!label) return '<span> </span>';
      const status = state.results[Number(label) - 1]?.status;
      const cls = status && status !== STATUS.VALID ? ` class="g--${status}"` : '';
      return `<span${cls}>${label}</span>`;
    })
    .join('\n');
  el.gutter.scrollTop = el.paste.scrollTop;
}

function dataRows() {
  return (state.hasHeader ? state.table.slice(1) : state.table).slice(0, MAX_ROWS);
}

function totalDataRows() {
  return Math.max(0, state.table.length - (state.hasHeader ? 1 : 0));
}

function validate() {
  state.results = validateIds(dataRows().map((r) => r[state.idCol]));
  // ข้อมูลเปลี่ยน → รหัสชุดเดิมใช้ไม่ได้แล้ว
  if (state.job) state.job.cancelled = true;
  state.job = null;
  state.codes = null;
}

// ---------- ตั้งค่าและสร้างรหัส ----------

function settings() {
  const type = document.querySelector('input[name="type"]:checked').value;
  const size = document.querySelector('input[name="size"]:checked').value;
  return {
    type,
    size,
    preset: PRESETS[size],
    showText: el.showText.checked,
    mask: el.mask.checked,
    skipProblems: el.skip.checked,
  };
}

function isConfirmed(r) {
  return r.status === STATUS.CHECKSUM && state.confirmed.has(r.id);
}

function targets() {
  return selectTargets(state.results, { skipProblems: settings().skipProblems, confirmed: state.confirmed });
}

function renderGenerate() {
  const s = settings();
  const hasBarcode = s.type !== 'qr';
  el.showText.disabled = !hasBarcode;
  el.mask.disabled = !hasBarcode || !s.showText;
  el.wrapShowText.classList.toggle('is-disabled', el.showText.disabled);
  el.wrapMask.classList.toggle('is-disabled', el.mask.disabled);

  const problems = state.results.filter((r) => r.status !== STATUS.VALID && !isConfirmed(r)).length;
  el.wrapSkip.hidden = problems === 0;
  el.skipText.textContent = `ข้ามรายการที่ต้องแก้ไข (${fmt(problems)} รายการ)`;

  const extraCols = extraColumns();
  el.wrapIncludeExtra.hidden = extraCols.length === 0;
  const names = state.hasHeader ? extraCols.map((c) => state.table[0][c]).filter(Boolean).join(' / ') : '';
  el.includeExtraText.textContent = names
    ? `ใส่คอลัมน์ ${names} ลงในไฟล์ Excel ด้วย`
    : 'ใส่คอลัมน์อื่นที่วางมาลงในไฟล์ Excel ด้วย';

  const n = targets().length;
  const busy = Boolean(state.job);
  const ready = Boolean(state.codes) && !busy;
  el.generate.hidden = ready;
  el.download.hidden = !ready;
  el.generate.disabled = busy || n === 0;
  el.download.disabled = state.exporting;
  el.cancel.hidden = !busy;
  el.progress.hidden = !busy;
  if (busy) return;

  el.generate.textContent = `สร้างรหัส ${fmt(n)} รายการ`;
  if (ready && !state.exporting) el.downloadText.textContent = `ดาวน์โหลด Excel (${fmt(exportCount())} แถว)`;
  if (!state.table.length) el.note.textContent = 'วางข้อมูลก่อน แล้วปุ่มนี้จะใช้ได้';
  else if (n === 0) el.note.textContent = 'ยังไม่มีเลขบัตรที่สร้างรหัสได้ แก้รายการที่ต้องแก้ไขก่อน';
  else if (state.codes && !state.exporting) el.note.textContent = `สร้างแล้ว ${fmt(state.codes.size)} รายการ คลิกที่รหัสในตารางเพื่อดูขนาดจริง`;
  else if (!state.codes) el.note.textContent = '';
}

function extraColumns() {
  return (state.table[0] || []).map((_, c) => c).filter((c) => c !== state.idCol);
}

function exportCount() {
  return state.codesFor.skipProblems ? state.codes.size : state.results.length;
}

async function download() {
  if (!state.codes || state.exporting) return;
  state.exporting = true;
  renderGenerate();
  el.downloadText.textContent = 'กำลังสร้างไฟล์ Excel…';
  el.note.textContent = 'ถ้าข้อมูลหลักพันแถว อาจใช้เวลาสักครู่';
  await new Promise((r) => setTimeout(r, 30)); // ให้ข้อความขึ้นก่อนเริ่มงานหนัก
  try {
    const s = state.codesFor;
    const extraCols = extraColumns();
    const rows = exportRows({
      results: state.results,
      source: dataRows(),
      extraCols,
      codes: state.codes,
      skipProblems: s.skipProblems,
      includeExtra: el.includeExtra.checked,
    });
    const extraHeaders = extraCols.map((c, k) => (state.hasHeader && state.table[0][c]) || `คอลัมน์ ${colLetter(c)}` || `ข้อมูล ${k + 1}`);
    const wb = await buildWorkbook(
      rows,
      { extraHeaders, hasQr: s.type !== 'barcode', hasBarcode: s.type !== 'qr' },
      (done, total) => (el.downloadText.textContent = `กำลังสร้างไฟล์ Excel… ${Math.round((done / total) * 80)}%`),
    );
    el.downloadText.textContent = 'กำลังบีบอัดไฟล์… 90%';
    await new Promise((r) => setTimeout(r, 30));
    const blob = await workbookBlob(wb);
    const name = exportFileName();
    saveAs(blob, name);
    state.exporting = false;
    renderGenerate();
    el.note.textContent = `ดาวน์โหลดแล้ว: ${name} (${fmt(rows.length)} แถว) ถ้าไม่เห็นไฟล์ ให้ดูในโฟลเดอร์ Downloads`;
  } catch (err) {
    state.exporting = false;
    renderGenerate();
    el.note.textContent = `สร้างไฟล์ไม่สำเร็จ: ${err.message} ลองกดดาวน์โหลดอีกครั้ง`;
  }
}

async function generate() {
  if (state.job) state.job.cancelled = true; // เริ่มใหม่ = ยกเลิกรอบเดิม
  const s = settings();
  const list = targets();
  if (!list.length) return;
  const job = { cancelled: false };
  state.job = job;
  renderGenerate(); // รหัสชุดเดิม (ถ้ามี) ยังแสดงในตารางจนกว่าชุดใหม่จะเสร็จ
  el.generate.textContent = `กำลังสร้าง… 0 / ${fmt(list.length)}`;
  el.progressFill.style.transform = 'scaleX(0)';
  el.note.textContent = '';

  // ให้ฟอนต์ตัวเลขใต้ Barcode โหลดเสร็จก่อนวาดลง canvas
  await document.fonts.load(`500 ${s.preset.fontSize}px "Chakra Petch"`).catch(() => {});

  const codes = await generateAll(list, s, (done, total) => {
    el.generate.textContent = `กำลังสร้าง… ${fmt(done)} / ${fmt(total)}`;
    el.progressFill.style.transform = `scaleX(${done / total})`;
  }, job);

  if (state.job !== job) return; // ถูกยกเลิกหรือข้อมูลเปลี่ยนระหว่างทาง
  state.job = null;
  if (job.cancelled) {
    renderGenerate();
    el.note.textContent = state.codes
      ? 'ยกเลิกแล้ว รหัสในตารางยังเป็นชุดก่อนหน้า'
      : 'ยกเลิกแล้ว ยังไม่ได้สร้างรหัส';
    return;
  }
  state.codes = codes;
  state.codesFor = s;
  render();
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

function codesHtml(index) {
  const c = state.codes.get(index);
  if (!c) return '<td class="ledger__codes"><span class="codes-none">ไม่ได้สร้าง</span></td>';
  return `<td class="ledger__codes"><button type="button" class="codes" data-index="${index}" aria-label="ดูรหัสของแถว ${index + 1} ขนาดจริง">
    ${c.qr ? `<img class="codes__qr" data-kind="qr" alt="" loading="lazy" />` : ''}
    ${c.barcode ? `<img class="codes__bc" data-kind="barcode" alt="" loading="lazy" />` : ''}
  </button></td>`;
}

function rowHtml(r, index, source, extraCols) {
  const d = describeStatus(r);
  const extra = extraCols.map((c) => escapeHtml(source[c])).filter(Boolean).join(' ');
  const ok = r.status === STATUS.VALID;
  return `<tr class="row row--${r.status}${ok ? '' : ' row--problem'}">
    <td class="ledger__no">${index + 1}</td>
    <td class="ledger__serial">${serialHtml(r)}${extra ? `<span class="ledger__extra">${extra}</span>` : ''}</td>
    ${state.codes ? codesHtml(index) : ''}
    <td class="ledger__stub">
      <span class="stub">
        <span class="mark mark--${r.status}">${ICONS[r.status]}</span>
        <span class="stub__text"><b>${escapeHtml(d.label)}</b>${d.detail ? `<small>${escapeHtml(d.detail)}</small>` : ''}${
          r.status === STATUS.CHECKSUM
            ? `<label class="confirm"><input type="checkbox" data-confirm="${index}"${isConfirmed(r) ? ' checked' : ''} /><span>ตรวจกับต้นฉบับแล้ว เลขนี้ถูกต้อง ให้สร้างรหัสจากเลขนี้</span></label>`
            : ''
        }</span>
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
  el.paste.classList.toggle('has-data', has);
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
  renderGenerate();
  if (!has) return;
  el.thCodes.hidden = !state.codes;

  const counts = {};
  for (const r of state.results) counts[r.status] = (counts[r.status] || 0) + 1;
  const valid = counts[STATUS.VALID] || 0;
  const problem = state.results.length - valid;
  $('count-all').textContent = fmt(state.results.length);
  $('count-valid').textContent = fmt(valid);
  $('count-problem').textContent = fmt(problem);
  $('btn-copy-problems').hidden = problem === 0;

  const order = [STATUS.FORMAT, STATUS.CHECKSUM, STATUS.DUPLICATE, STATUS.SCIENTIFIC, STATUS.EMPTY];
  const names = {
    [STATUS.FORMAT]: 'รูปแบบผิด',
    [STATUS.CHECKSUM]: 'ไม่ผ่านสูตรตรวจเลขบัตร',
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
  const extraName = state.hasHeader ? extraCols.map((c) => state.table[0][c]).filter(Boolean).join(' / ') : '';
  el.thSerial.textContent = extraName ? `เลขบัตรประชาชน และ ${extraName}` : 'เลขบัตรประชาชน';

  const source = dataRows();
  el.rows.innerHTML = state.results.map((r, i) => rowHtml(r, i, source[i], extraCols)).join('');
  // ใส่ภาพทีหลังผ่าน DOM: เร็วกว่าให้ browser parse data URL หลาย MB ใน HTML
  if (state.codes) {
    el.rows.querySelectorAll('.codes').forEach((btn) => {
      const c = state.codes.get(Number(btn.dataset.index));
      btn.querySelectorAll('img').forEach((img) => (img.src = c[img.dataset.kind].url));
    });
  }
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
  renderGutter(); // ให้เลขแถวตามบรรทัดทันทีขณะพิมพ์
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
  renderGutter();
});

el.hasHeader.addEventListener('change', () => {
  state.hasHeader = el.hasHeader.checked;
  validate();
  renderOptions();
  render();
  renderGutter();
});

el.paste.addEventListener('scroll', () => {
  el.gutter.scrollTop = el.paste.scrollTop;
});

el.filters.forEach((b) =>
  b.addEventListener('click', () => {
    state.filter = b.dataset.filter;
    applyFilter();
  }),
);

// ข้อมูลจำลอง: มีเฉพาะตอน npm run dev (ตอน build ปุ่มถูกลบออกจาก HTML และโค้ดนี้ถูกตัดทิ้ง)
if (import.meta.env.DEV) {
  import('./sample.js').then(({ sampleText }) => {
    const loadSample = () => {
      el.paste.value = sampleText();
      state.undoText = null;
      state.filter = 'all';
      readInput({ fresh: true });
    };
    document.getElementById('btn-sample')?.addEventListener('click', loadSample);
    document.getElementById('btn-sample-empty')?.addEventListener('click', loadSample);
  });
}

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

// ตั้งค่าเปลี่ยน: ถ้าเคยสร้างแล้ว สร้างใหม่ให้อัตโนมัติ
document.querySelectorAll('input[name="type"], input[name="size"], #show-text, #mask').forEach((input) =>
  input.addEventListener('change', () => {
    if (state.codes) generate();
    else renderGenerate();
  }),
);

el.skip.addEventListener('change', () => {
  if (state.codes) generate();
  else renderGenerate();
});

// คัดลอกรายการที่ต้องแก้ไข (วางใน Excel ได้เป็นตาราง)
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // iframe ของ Apps Script อาจไม่อนุญาต Clipboard API → ใช้วิธีเดิม
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

let copyTimer;
$('btn-copy-problems').addEventListener('click', async () => {
  const n = state.results.filter((r) => r.status !== STATUS.VALID).length;
  const ok = await copyText(problemsTsv(state.results));
  const label = $('copy-problems-text');
  label.textContent = ok ? `คัดลอกแล้ว ${fmt(n)} รายการ นำไปวางใน Excel ได้เลย` : 'คัดลอกไม่สำเร็จ ลองอีกครั้ง';
  clearTimeout(copyTimer);
  copyTimer = setTimeout(() => (label.textContent = 'คัดลอกรายการที่ต้องแก้ไข'), 3000);
});

el.generate.addEventListener('click', generate);
el.download.addEventListener('click', download);
el.includeExtra.addEventListener('change', renderGenerate);

el.cancel.addEventListener('click', () => {
  if (state.job) state.job.cancelled = true;
});

// ดูรหัสขนาดจริง
// ยืนยันใช้เลขที่ไม่ผ่านสูตรตรวจ: ถ้าสร้างรหัสแล้ว สร้าง/ลบเฉพาะแถวนั้น ไม่ต้องสร้างใหม่ทั้งหมด
el.rows.addEventListener('change', async (e) => {
  const box = e.target.closest('input[data-confirm]');
  if (!box) return;
  const index = Number(box.dataset.confirm);
  const r = state.results[index];
  if (box.checked) state.confirmed.add(r.id);
  else state.confirmed.delete(r.id);

  if (state.codes && state.codesFor.skipProblems) {
    if (box.checked) {
      const one = await generateAll([{ index, id: r.id }], state.codesFor, () => {});
      if (!state.codes) return; // ข้อมูลเปลี่ยนระหว่างทาง
      state.codes.set(index, one.get(index));
    } else {
      state.codes.delete(index);
    }
  }
  const wrap = document.querySelector('.ledger-wrap');
  const top = wrap.scrollTop;
  render();
  wrap.scrollTop = top;
});

el.rows.addEventListener('click', (e) => {
  const btn = e.target.closest('.codes');
  if (!btn) return;
  const index = Number(btn.dataset.index);
  const c = state.codes.get(index);
  const r = state.results[index];
  el.viewerTitle.textContent = `แถว ${index + 1}: ${r.id.length === 13 ? formatId(r.id) : r.id}`;
  el.viewerBody.innerHTML = [
    c.qr ? `<figure><img src="${c.qr.url}" width="${c.qr.w}" height="${c.qr.h}" alt="QR Code ของแถว ${index + 1}" /><figcaption>QR Code</figcaption></figure>` : '',
    c.barcode ? `<figure><img src="${c.barcode.url}" width="${c.barcode.w}" height="${c.barcode.h}" alt="Barcode ของแถว ${index + 1}" /><figcaption>Barcode (Code 128)</figcaption></figure>` : '',
  ].join('');
  el.viewer.showModal();
});

$('viewer-close').addEventListener('click', () => el.viewer.close());
el.viewer.addEventListener('click', (e) => {
  if (e.target === el.viewer) el.viewer.close(); // คลิกพื้นหลังเพื่อปิด
});

// ---------- เริ่มต้น ----------
hydrateIcons();
render();
renderGutter();
el.paste.focus();
