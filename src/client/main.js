import './fonts.css';
import './styles.css';
import { parseTable, guessColumn, hasHeaderRow, lineLabels } from './parser.js';
import { validateValues, STATUS } from './validator.js';
import { describeStatus, barcodeNote } from './messages.js';
import { ICONS, hydrateIcons } from './icons.js';
import { PRESETS, selectTargets } from './codes.js';
import { generateAll } from './generator.js';
import { exportRows, buildWorkbook, workbookBlob, exportFileName } from './exporter.js';
import { saveAs } from 'file-saver';
import { problemsTsv } from './report.js';
import { readImportFile, rowsToTsv } from './importer.js';

const CHUNK_SIZE = 1000; // สร้างรหัสทีละก้อน (ข้อมูลกี่แถวก็ได้ ไม่ตัดทิ้ง)
const PAGE_SIZE = 500; // ตารางแสดงทีละ 500 แถว ข้อมูลหลักหมื่นหน้าเว็บจะไม่หน่วง
const BIG_ROWS = 5000; // เกินนี้แจ้งว่าจะใช้เวลานานขึ้น

const $ = (id) => document.getElementById(id);
const el = {
  paste: $('paste'),
  pasteBox: document.querySelector('.paste-box'),
  gutter: $('gutter'),
  importBtn: $('btn-import'),
  importText: $('import-text'),
  fileInput: $('file-input'),
  importError: $('import-error'),
  count: $('paste-count'),
  clear: $('btn-clear'),
  options: $('options'),
  fieldColumn: $('field-column'),
  column: $('id-column'),
  hasHeader: $('has-header'),
  empty: $('empty'),
  result: $('result'),
  alerts: $('alerts'),
  breakdown: $('breakdown'),
  rows: $('rows'),
  thSerial: $('th-serial'),
  filterEmpty: $('filter-empty'),
  more: $('btn-more'),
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
  col: 0, // คอลัมน์ที่จะสร้างรหัส
  hasHeader: false,
  filter: 'all',
  shown: PAGE_SIZE, // จำนวนแถวที่แสดงในตาราง (กด "แสดงเพิ่ม" เพื่อเพิ่ม)
  results: [],
  undoText: null,
  importedFrom: null, // { name, sheet? } เมื่อข้อมูลมาจากไฟล์ (ล้างเมื่อแก้ข้อความเอง)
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

/** fresh = ข้อมูลชุดใหม่ (วาง/ตัวอย่าง) → เลือกคอลัมน์และเดาหัวตารางใหม่ */
function readInput({ fresh = false } = {}) {
  state.table = parseTable(el.paste.value);
  const width = state.table[0]?.length ?? 0;
  if (fresh || state.col >= width) {
    state.col = guessColumn(state.table);
    state.hasHeader = hasHeaderRow(state.table, state.col);
  }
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
  return state.hasHeader ? state.table.slice(1) : state.table;
}

function totalDataRows() {
  return Math.max(0, state.table.length - (state.hasHeader ? 1 : 0));
}

function columnName(c) {
  return (state.hasHeader && state.table[0]?.[c]) || '';
}

function validate() {
  state.results = validateValues(dataRows().map((r) => r[state.col]));
  state.shown = PAGE_SIZE;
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

function targets() {
  return selectTargets(state.results, { skipProblems: settings().skipProblems });
}

function renderGenerate() {
  const s = settings();
  const hasBarcode = s.type !== 'qr';
  el.showText.disabled = !hasBarcode;
  el.mask.disabled = !hasBarcode || !s.showText;
  el.wrapShowText.classList.toggle('is-disabled', el.showText.disabled);
  el.wrapMask.classList.toggle('is-disabled', el.mask.disabled);

  const duplicates = state.results.filter((r) => r.status === STATUS.DUPLICATE).length;
  el.wrapSkip.hidden = duplicates === 0;
  el.skipText.textContent = `ข้ามค่าที่ซ้ำ (${fmt(duplicates)} รายการ)`;

  const extraCols = extraColumns();
  el.wrapIncludeExtra.hidden = extraCols.length === 0;
  const names = extraCols.map(columnName).filter(Boolean).join(' / ');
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
  else if (n === 0) el.note.textContent = 'ยังไม่มีข้อมูลที่สร้างรหัสได้ แก้รายการที่ต้องแก้ไขก่อน';
  else if (state.codes && !state.exporting) el.note.textContent = `สร้างแล้ว ${fmt(state.codes.size)} รายการ แตะที่รหัสในตารางเพื่อดูขนาดจริง`;
  else if (!state.codes) el.note.textContent = '';
}

function extraColumns() {
  return (state.table[0] || []).map((_, c) => c).filter((c) => c !== state.col);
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
    const extraHeaders = extraCols.map((c) => columnName(c) || `คอลัมน์ ${colLetter(c)}`);
    const wb = await buildWorkbook(
      rows,
      { extraHeaders, valueHeader: columnName(state.col), hasQr: s.type !== 'barcode', hasBarcode: s.type !== 'qr' },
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
  const chunks = Math.ceil(list.length / CHUNK_SIZE);
  el.progressFill.style.transform = 'scaleX(0)';
  el.note.textContent = '';

  // ให้ฟอนต์ใต้ Barcode โหลดเสร็จก่อนวาดลง canvas
  await document.fonts.load(`500 ${s.preset.fontSize}px "Chakra Petch"`).catch(() => {});

  el.note.textContent = chunks > 1 ? `แบ่งสร้างเป็น ${fmt(chunks)} ก้อน ก้อนละ ${fmt(CHUNK_SIZE)} แถว ดาวน์โหลดได้ไฟล์เดียวครบทุกแถว` : '';
  const codes = await generateAll(list, s, (done, total, chunk, chunkCount) => {
    const part = chunkCount > 1 ? ` (ก้อน ${fmt(chunk)}/${fmt(chunkCount)})` : '';
    el.generate.textContent = `กำลังสร้าง… ${fmt(done)} / ${fmt(total)}${part}`;
    el.progressFill.style.transform = `scaleX(${done / total})`;
  }, job, { chunkSize: CHUNK_SIZE });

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
  el.column.innerHTML = head
    .map((_, c) => {
      const hint = state.hasHeader ? head[c] : sampleRow[c];
      const text = hint ? `คอลัมน์ ${colLetter(c)}: ${hint.slice(0, 24)}` : `คอลัมน์ ${colLetter(c)}`;
      return `<option value="${c}">${escapeHtml(text)}</option>`;
    })
    .join('');
  el.column.value = String(state.col);
}

function valueHtml(r) {
  if (r.status === STATUS.EMPTY) return '<span class="value value--none">ว่าง</span>';
  const text = r.status === STATUS.SCIENTIFIC ? r.raw : r.value;
  return `<span class="value${r.status === STATUS.SCIENTIFIC ? ' value--raw' : ''}" title="${escapeHtml(text)}">${escapeHtml(text)}</span>`;
}

function codesHtml(index) {
  const c = state.codes.get(index);
  if (!c) return '<td class="ledger__codes"><span class="codes-none">ไม่ได้สร้าง</span></td>';
  return `<td class="ledger__codes"><button type="button" class="codes" data-index="${index}" aria-label="ดูรหัสของแถว ${index + 1} ขนาดจริง">
    ${c.qr ? `<img class="codes__qr" data-kind="qr" alt="" loading="lazy" />` : ''}
    ${c.barcode ? `<img class="codes__bc" data-kind="barcode" alt="" loading="lazy" />` : ''}
  </button></td>`;
}

function rowHtml(r, index, source, extraCols, wantBarcode) {
  const d = describeStatus(r);
  const extra = extraCols.map((c) => escapeHtml(source[c])).filter(Boolean).join(' ');
  const ok = r.status === STATUS.VALID;
  const qrOnly = wantBarcode && r.status !== STATUS.EMPTY && r.status !== STATUS.SCIENTIFIC && r.status !== STATUS.TOOLONG ? barcodeNote(r.barcode) : '';
  return `<tr class="row row--${r.status}${ok ? '' : ' row--problem'}">
    <td class="ledger__no">${index + 1}</td>
    <td class="ledger__serial">${valueHtml(r)}${extra ? `<span class="ledger__extra">${extra}</span>` : ''}</td>
    ${state.codes ? codesHtml(index) : ''}
    <td class="ledger__stub">
      <span class="stub">
        <span class="mark mark--${r.status}">${ICONS[r.status]}</span>
        <span class="stub__text"><b>${escapeHtml(d.label)}</b>${d.detail ? `<small>${escapeHtml(d.detail)}</small>` : ''}${
          qrOnly ? `<small class="stub__qronly">${escapeHtml(qrOnly)}</small>` : ''
        }</span>
      </span>
    </td>
  </tr>`;
}

function renderAlerts(counts) {
  const parts = [];
  const total = totalDataRows();
  if (total > BIG_ROWS) {
    parts.push(alertHtml('info', `ข้อมูล ${fmt(total)} แถว จะแบ่งสร้างเป็นก้อนละ ${fmt(CHUNK_SIZE)} แถว`,
      'ใช้เวลานานขึ้น (ประมาณ 10–20 วินาทีต่อ 2,000 แถว มือถืออาจนานกว่า) และไฟล์ Excel จะใหญ่ขึ้น (ราว 5 MB ต่อ 1,000 แถว) ระหว่างนี้อย่าปิดหน้าเว็บ เมื่อเสร็จจะดาวน์โหลดได้เป็นไฟล์เดียวครบทุกแถว'));
  }
  if (counts[STATUS.SCIENTIFIC]) {
    parts.push(alertHtml('checksum', `Excel แปลงตัวเลข ${fmt(counts[STATUS.SCIENTIFIC])} แถวเป็นรูปแบบ 1.23457E+12`,
      'ตัวเลขแบบนี้ถูกปัดเศษไปแล้ว กู้คืนไม่ได้ วิธีแก้: ใน Excel เลือกคอลัมน์นั้น คลิกขวา > จัดรูปแบบเซลล์ > ข้อความ (Text) พิมพ์หรือวางค่าเดิมใหม่ แล้ว copy มาวางที่นี่อีกครั้ง'));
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
  const from = state.importedFrom
    ? ` จาก ${state.importedFrom.name}${state.importedFrom.sheet ? ` (ชีต ${state.importedFrom.sheet})` : ''}`
    : '';
  el.count.textContent = has
    ? `${fmt(total)} แถว${state.hasHeader ? ' (ไม่นับหัวตาราง)' : ''}${from}`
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

  const wantBarcode = settings().type !== 'qr';
  const qrOnly = wantBarcode
    ? state.results.filter((r) => r.status === STATUS.VALID && !r.barcode.ok).length
    : 0;
  const order = [STATUS.DUPLICATE, STATUS.SCIENTIFIC, STATUS.TOOLONG, STATUS.EMPTY];
  const names = {
    [STATUS.DUPLICATE]: 'ซ้ำ',
    [STATUS.SCIENTIFIC]: 'ถูก Excel แปลงเป็น E+',
    [STATUS.TOOLONG]: 'ยาวเกิน QR',
    [STATUS.EMPTY]: 'ว่าง',
  };
  const tallies = order
    .filter((s) => counts[s])
    .map((s) => `<span class="tally tally--${s}"><span class="mark mark--${s}">${ICONS[s]}</span>${names[s]} ${fmt(counts[s])}</span>`);
  if (qrOnly) tallies.push(`<span class="tally"><span class="mark mark--info">${ICONS.info}</span>ได้เฉพาะ QR ${fmt(qrOnly)}</span>`);
  if (!problem && valid) tallies.unshift(`<span class="tally tally--valid"><span class="mark mark--valid">${ICONS.valid}</span>ทุกแถวพร้อมสร้าง</span>`);
  el.breakdown.innerHTML = tallies.join('');

  renderAlerts(counts);

  const extraCols = extraColumns();
  const valueName = columnName(state.col) || 'ข้อมูล';
  const extraName = extraCols.map(columnName).filter(Boolean).join(' / ');
  el.thSerial.textContent = extraName ? `${valueName} และ ${extraName}` : valueName;

  renderRows();
}

/** เลขแถวที่ผ่านตัวกรองปัจจุบัน */
function filteredIndexes() {
  const out = [];
  state.results.forEach((r, i) => {
    if (state.filter === 'all' || (state.filter === 'valid') === (r.status === STATUS.VALID)) out.push(i);
  });
  return out;
}

/** วาดตารางเฉพาะ state.shown แถวแรกที่ผ่านตัวกรอง (append = ต่อท้ายแถวที่วาดไว้แล้ว) */
function renderRows({ append = false } = {}) {
  const idx = filteredIndexes();
  const from = append ? el.rows.rows.length : 0;
  const slice = idx.slice(from, state.shown);
  const extraCols = extraColumns();
  const wantBarcode = settings().type !== 'qr';
  const source = dataRows();
  const html = slice.map((i) => rowHtml(state.results[i], i, source[i], extraCols, wantBarcode)).join('');
  if (append) el.rows.insertAdjacentHTML('beforeend', html);
  else el.rows.innerHTML = html;
  // ใส่ภาพทีหลังผ่าน DOM: เร็วกว่าให้ browser parse data URL หลาย MB ใน HTML
  if (state.codes) {
    el.rows.querySelectorAll('.codes:not([data-ready])').forEach((btn) => {
      const c = state.codes.get(Number(btn.dataset.index));
      btn.querySelectorAll('img').forEach((img) => (img.src = c[img.dataset.kind].url));
      btn.dataset.ready = '';
    });
  }

  el.rows.dataset.filter = state.filter;
  el.filters.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.filter === state.filter)));
  el.filterEmpty.hidden = idx.length > 0;
  el.filterEmpty.textContent = state.filter === 'problem' ? 'ไม่มีรายการที่ต้องแก้ไข' : 'ยังไม่มีรายการที่พร้อมสร้าง';
  const rest = idx.length - Math.min(state.shown, idx.length);
  el.more.hidden = rest <= 0;
  el.more.textContent = `แสดงอีก ${fmt(Math.min(PAGE_SIZE, rest))} แถว (แสดงอยู่ ${fmt(idx.length - rest)} จาก ${fmt(idx.length)})`;
}

// ---------- เหตุการณ์ ----------

let timer;
el.paste.addEventListener('input', (e) => {
  clearTimeout(timer);
  state.undoText = null;
  state.importedFrom = null; // แก้ข้อความเองแล้ว ไม่ได้ตรงกับไฟล์อีกต่อไป
  el.importError.hidden = true;
  renderGutter(); // ให้เลขแถวตามบรรทัดทันทีขณะพิมพ์
  const fresh = e.inputType === 'insertFromPaste' || state.table.length === 0;
  // วางข้อมูล = ตรวจทันที, พิมพ์แก้ = รอให้หยุดพิมพ์ก่อน
  if (e.inputType === 'insertFromPaste') readInput({ fresh });
  else timer = setTimeout(() => readInput({ fresh }), 250);
});

el.column.addEventListener('change', () => {
  state.col = Number(el.column.value);
  state.hasHeader = hasHeaderRow(state.table, state.col) || state.hasHeader;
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
    state.shown = PAGE_SIZE;
    renderRows();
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

// ---------- นำเข้าไฟล์ (อ่านในเครื่อง ไม่ส่งไฟล์ไปที่ใด) ----------

async function importFile(file) {
  if (!file) return;
  el.importError.hidden = true;
  el.importBtn.disabled = true;
  el.importText.textContent = 'กำลังอ่านไฟล์…';
  try {
    const { rows, sheet } = await readImportFile(file);
    el.paste.value = rowsToTsv(rows);
    state.importedFrom = { name: file.name, sheet };
    state.undoText = null;
    state.filter = 'all';
    readInput({ fresh: true });
  } catch (err) {
    el.importError.textContent = `นำเข้า ${file.name} ไม่สำเร็จ: ${err.message}`;
    el.importError.hidden = false;
  } finally {
    el.importBtn.disabled = false;
    el.importText.textContent = 'นำเข้าไฟล์';
    el.fileInput.value = ''; // ให้เลือกไฟล์เดิมซ้ำได้
  }
}

el.importBtn.addEventListener('click', () => el.fileInput.click());
el.fileInput.addEventListener('change', () => importFile(el.fileInput.files[0]));

// ลากไฟล์มาวางที่กล่องวางข้อมูล
el.pasteBox.addEventListener('dragover', (e) => {
  if (![...e.dataTransfer.types].includes('Files')) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'copy';
  el.pasteBox.classList.add('is-dragover');
});
el.pasteBox.addEventListener('dragleave', (e) => {
  if (!el.pasteBox.contains(e.relatedTarget)) el.pasteBox.classList.remove('is-dragover');
});
el.pasteBox.addEventListener('drop', (e) => {
  el.pasteBox.classList.remove('is-dragover');
  const file = e.dataTransfer.files[0];
  if (!file) return; // ลากข้อความมาวาง: ให้ browser จัดการตามปกติ
  e.preventDefault();
  importFile(file);
});

el.clear.addEventListener('click', () => {
  state.importedFrom = null;
  el.importError.hidden = true;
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

// ตั้งค่าเปลี่ยน: ถ้าเคยสร้างแล้ว สร้างใหม่ให้อัตโนมัติ (ยังไม่สร้าง = อัปเดตตาราง เช่น ข้อความ "ได้เฉพาะ QR")
document.querySelectorAll('input[name="type"], input[name="size"], #show-text, #mask, #skip').forEach((input) =>
  input.addEventListener('change', () => {
    if (state.codes) generate();
    else render();
  }),
);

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

el.more.addEventListener('click', () => {
  state.shown += PAGE_SIZE;
  renderRows({ append: true });
});

el.generate.addEventListener('click', generate);
el.download.addEventListener('click', download);
el.includeExtra.addEventListener('change', renderGenerate);

el.cancel.addEventListener('click', () => {
  if (state.job) state.job.cancelled = true;
});

// ดูรหัสขนาดจริง
el.rows.addEventListener('click', (e) => {
  const btn = e.target.closest('.codes');
  if (!btn) return;
  const index = Number(btn.dataset.index);
  const c = state.codes.get(index);
  const r = state.results[index];
  el.viewerTitle.textContent = `แถว ${index + 1}: ${r.value}`;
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
// โฟกัสช่องวางข้อมูลเฉพาะเครื่องที่ใช้เมาส์ (มือถือ/แท็บเล็ตจะไม่เด้งคีย์บอร์ดขึ้นมาเอง)
if (window.matchMedia('(pointer: fine)').matches) el.paste.focus({ preventScroll: true });
