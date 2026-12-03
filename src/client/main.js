import { inputLineInfo } from './parser.js';
import { STATUS } from './validator.js';
import { describeStatus, barcodeNote, MAP_BARCODE_NOTE } from './messages.js';
import { ICONS, hydrateIcons } from './icons.js';
import { PRESETS, selectTargets } from './codes.js';
import { validateMappedRows } from './maps.js';
import { inspectInput } from './input-data.js';
import { generateAll } from './generator.js';
import ExportWorker from './export-worker.js?worker&inline';
import InputWorker from './input-worker.js?worker&inline';
import { inAppBrowser, externalBrowserUrl, shareableExportFile, exportDownloadUrl, startExportDownload } from './download.js';
import { problemsTsv } from './report.js';
import { readImportFile, rowsToTsv } from './importer.js';
import { defaultBaseName, exportNames, splitSizes } from './filenames.js';

const GENERATION_CHUNK_SIZE = 1000;
const LARGE_BATCH_ROWS = 5000;
const DESKTOP_RESULT_PAGE_SIZE = 500;
const LARGE_DESKTOP_RESULT_PAGE_SIZE = 100;
const MOBILE_RESULT_PAGE_SIZE = 15;
const MAX_EXPORT_FILES = 100;
const BACKGROUND_INPUT_LENGTH = 24_000;
const mobileResults = window.matchMedia('(max-width: 640px)');
const stackedWorkspace = window.matchMedia('(max-width: 960px)');

const $ = (id) => document.getElementById(id);
const el = {
  paste: $('paste'),
  pasteBox: document.querySelector('.paste-box'),
  workbench: $('workbench'),
  pasteHeaderPreview: $('paste-header-preview'),
  pasteHeaderText: $('paste-header-text'),
  pasteGutterHeader: $('paste-gutter-header'),
  gutter: $('gutter'),
  gutterLines: $('gutter-lines'),
  inputProgress: $('input-progress'),
  importBtn: $('btn-import'),
  importLabel: $('import-label'),
  emptyImport: $('empty-import'),
  pasteTools: $('paste-tools'),
  fileInput: $('file-input'),
  importError: $('import-error'),
  count: $('paste-count'),
  clear: $('btn-clear'),
  options: $('options'),
  fieldColumn: $('field-column'),
  column: $('id-column'),
  mapActions: $('map-actions'),
  mapMode: $('btn-map-mode'),
  mapModeCount: $('map-mode-count'),
  mapText: $('btn-map-text'),
  mapColumnsToggle: $('map-columns-toggle'),
  mapColumns: $('map-columns'),
  mapLatitude: $('map-latitude'),
  longitude: $('map-longitude'),
  mapCoordinateExample: $('map-coordinate-example'),
  wrapHasHeader: $('wrap-has-header'),
  hasHeader: $('has-header'),
  empty: $('empty'),
  result: $('result'),
  resultActions: $('result-actions'),
  alerts: $('alerts'),
  breakdown: $('breakdown'),
  rows: $('rows'),
  ledger: $('ledger-wrap'),
  ledgerPagination: $('ledger-pagination'),
  ledgerPrev: $('ledger-prev'),
  ledgerNext: $('ledger-next'),
  ledgerRange: $('ledger-range'),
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
  topbarAction: $('topbar-action'),
  generate: $('btn-generate'),
  download: $('btn-download'),
  downloadText: $('download-text'),
  exportToast: $('export-toast'),
  exportStatus: $('export-status'),
  exportPercent: $('export-percent'),
  exportProgress: $('export-progress'),
  exportProgressFill: $('export-progress-fill'),
  exportFilename: $('export-filename'),
  exportOpenBrowser: $('export-open-browser'),
  exportFile: $('export-file'),
  exportShare: $('export-share'),
  exportAction: $('export-action'),
  exportRecovery: $('export-recovery'),
  exportCopyInput: $('export-copy-input'),
  exportCopyStatus: $('export-copy-status'),
  wrapIncludeExtra: $('wrap-include-extra'),
  includeExtra: $('include-extra'),
  includeExtraText: $('include-extra-text'),
  exportDialog: $('export-dialog'),
  exportForm: $('export-form'),
  exportRowCount: $('export-row-count'),
  exportSingle: $('export-single'),
  exportPdf: $('export-pdf'),
  exportSplitDescription: $('export-split-description'),
  exportSubmit: $('export-submit'),
  split: $('split'),
  splitCount: $('split-count'),
  splitDecrease: $('split-decrease'),
  splitIncrease: $('split-increase'),
  wrapSplitCount: $('wrap-split-count'),
  splitCountHint: $('split-count-hint'),
  exportFileName: $('export-file-name'),
  exportFileExt: $('export-file-ext'),
  exportFileNameHint: $('export-file-name-hint'),
  wrapCustomNames: $('wrap-custom-names'),
  customNames: $('custom-names'),
  partNames: $('part-names'),
  settingsSave: $('settings-done'),
  generationDialog: $('generation-dialog'),
  generationTitle: $('generation-title'),
  generationMessage: $('generation-message'),
  generationBatch: $('generation-batch'),
  generationError: $('generation-error'),
  cancel: $('btn-cancel'),
  progressBar: $('progress-bar'),
  progressCount: $('progress-count'),
  progressFill: $('progress-fill'),
  progressText: $('progress-text'),
  // ข้อความใต้ปุ่มเป็นตัวเลือก: ถ้าลบออกจาก HTML ให้เขียนลง element ลอยแทน หน้าเว็บจะไม่พัง
  note: $('generate-note') || document.createElement('p'),
  viewer: $('viewer'),
  viewerTitle: $('viewer-title'),
  viewerBody: $('viewer-body'),
};

const state = {
  hasUsedWorkspace: false,
  table: [], // ทุกแถวที่วาง (รวมหัวตาราง)
  col: 0, // คอลัมน์ที่จะสร้างรหัส
  mapsEnabled: true,
  mapOverrides: new Map(),
  mapRows: [],
  mapSource: null,
  manualMapSource: false,
  hasHeader: false,
  filter: 'all',
  resultPage: 0,
  results: [],
  undoText: null,
  importedFrom: null, // { name, sheet? } เมื่อข้อมูลมาจากไฟล์ (ล้างเมื่อแก้ข้อความเอง)
  codes: null, // Map<index, {qr?, barcode?}> หลังกดสร้าง
  codesFor: null, // การตั้งค่าที่ใช้สร้าง codes ชุดนี้
  imageCache: null, // ภาพของข้อมูลชุดปัจจุบัน เก็บไว้ใช้เมื่อสลับชนิดรหัส
  job: null, // { cancelled } ระหว่างกำลังสร้าง
  exportWorker: null,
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

let inputTimer = null;
let freshInputPending = false;
let inputTask = null;
let inputLoading = false;
let inputFailed = false;
let lineInfo = inputLineInfo('', false);

function cancelInputTask() {
  inputTask?.worker?.terminate();
  inputTask = null;
}

function setInputLoading(loading) {
  inputLoading = loading;
  el.inputProgress.hidden = !loading;
  el.pasteBox.classList.toggle('is-checking', loading);
  el.result.setAttribute('aria-busy', String(loading));
  for (const control of [el.result, el.resultActions, el.options, el.wrapHasHeader, el.mapColumns, el.mapColumnsToggle, el.mapActions, $('btn-find'), $('btn-trim')]) {
    control.inert = loading || inputFailed;
  }
  if (loading) {
    el.pasteBox.classList.add('has-data');
    el.clear.hidden = false;
    renderGenerate();
  }
}

function finishInput(snapshot, pasteEdit) {
  cancelInputTask();
  inputFailed = !snapshot;
  invalidateCodes();
  state.imageCache = null;
  if (pasteEdit) {
    el.paste.value = pasteEdit.text;
    el.paste.setSelectionRange(pasteEdit.caret, pasteEdit.caret);
  }
  if (!snapshot) {
    setInputLoading(false);
    el.importError.textContent = 'ตรวจข้อมูลไม่สำเร็จ ลองวางข้อมูลอีกครั้ง';
    el.importError.hidden = false;
    renderGenerate();
    return;
  }
  const { lines, ...data } = snapshot;
  Object.assign(state, data);
  lineInfo = lines;
  state.resultPage = 0;
  const wasLoading = inputLoading;
  setInputLoading(false);
  renderOptions();
  render({ animateIntro: !wasLoading });
  renderGutter({ deferred: wasLoading });
}

/** fresh = ข้อมูลชุดใหม่ → เลือกคอลัมน์และเดาหัวตารางใหม่ */
function readInput({ fresh = freshInputPending, layout, pasteEdit } = {}) {
  clearTimeout(inputTimer);
  inputTimer = null;
  freshInputPending = false;
  cancelInputTask();
  const payload = {
    text: pasteEdit?.text ?? el.paste.value,
    fresh,
    layout,
    column: state.col,
    hasHeader: state.hasHeader,
    manualSource: state.manualMapSource ? state.mapSource : null,
    mapsEnabled: state.mapsEnabled,
    overrides: Array.from(state.mapOverrides, ([index, enabled]) => [index, enabled, state.mapRows[index]?.link]),
  };
  if (payload.text.length < BACKGROUND_INPUT_LENGTH) {
    finishInput(inspectInput(payload), pasteEdit);
    return;
  }

  setInputLoading(true);
  const task = { worker: null, fresh };
  inputTask = task;
  const fallback = () => {
    if (inputTask !== task) return;
    task.worker?.terminate();
    task.worker = null;
    requestAnimationFrame(() => setTimeout(() => {
      if (inputTask !== task) return;
      let snapshot;
      try {
        snapshot = inspectInput(payload);
      } catch {
        snapshot = null;
      }
      finishInput(snapshot, pasteEdit);
    }, 0));
  };
  try {
    const worker = new InputWorker();
    task.worker = worker;
    worker.onmessage = ({ data }) => {
      if (inputTask === task) finishInput(data, pasteEdit);
    };
    worker.onerror = fallback;
    worker.onmessageerror = fallback;
    worker.postMessage(payload);
  } catch {
    fallback();
  }
}

let gutterMetrics = { height: 24, padding: 0 };
let gutterRange = '';

function updatePasteHeaderPreview() {
  if (inputLoading) return;
  const { scrollTop, scrollLeft } = el.paste;
  const headerSelection = lineInfo.labels.length > 1 ? lineInfo.header : null;
  const pinned = headerSelection && scrollTop > headerSelection.index * gutterMetrics.height + gutterMetrics.padding;
  const editingHeader = headerSelection && el.paste.matches(':focus') &&
    el.paste.selectionStart <= headerSelection.end && el.paste.selectionEnd >= headerSelection.start;
  el.pasteHeaderPreview.hidden = !headerSelection || (editingHeader && !pinned);
  el.pasteGutterHeader.hidden = !pinned;
  if (!el.pasteHeaderPreview.hidden) {
    el.pasteHeaderPreview.style.width = `${el.paste.clientWidth}px`;
    el.pasteBox.style.setProperty('--editor-scroll-top', `${scrollTop}px`);
    el.pasteHeaderText.style.transform = `translateX(${-scrollLeft}px)`;
  }
}

// เลขแถวข้างกล่องวางข้อมูล: ตรงกับเลข "แถว" ในตาราง และมีสีตามสถานะของแถวนั้น
function renderGutter({ deferred = false } = {}) {
  el.pasteBox.classList.toggle('has-data', Boolean(el.paste.value));
  const headerIdx = lineInfo.header?.index ?? -1;
  el.pasteBox.classList.toggle('header-on-first-line', headerIdx === 0);
  el.paste.classList.toggle('has-header', headerIdx >= 0);
  const onlyHeader = headerIdx === 0 && lineInfo.labels.length === 1;
  el.paste.classList.toggle('header-only', onlyHeader);
  el.pasteBox.style.setProperty('--header-line-index', Math.max(0, headerIdx));
  el.pasteHeaderText.textContent = onlyHeader ? '' : (lineInfo.header?.text ?? '');
  el.gutter.style.setProperty('--gutter-digits', lineInfo.digits);
  gutterRange = '';
  if (deferred) queueGutterResize();
  else resizeGutter();
}

let gutterResizeFrame = null;

function queueGutterResize() {
  if (gutterResizeFrame !== null) return;
  gutterResizeFrame = requestAnimationFrame(() => {
    gutterResizeFrame = null;
    resizeGutter();
  });
}

function resizeGutter() {
  if (inputLoading) return;
  const style = getComputedStyle(el.paste);
  gutterMetrics = { height: parseFloat(style.lineHeight) || 24, padding: parseFloat(style.paddingTop) || 0 };
  renderGutterViewport();
  updatePasteHeaderPreview();
}

function renderGutterViewport() {
  if (inputLoading) return;
  const { scrollTop, clientHeight } = el.paste;
  const { height, padding } = gutterMetrics;
  const { labels, header } = lineInfo;
  const first = Math.min(labels.length, Math.max(0, Math.floor((scrollTop - padding) / height) - 2));
  const last = Math.min(labels.length, Math.ceil((scrollTop + clientHeight - padding) / height) + 2);
  el.gutterLines.style.transform = `translateY(${first * height - scrollTop}px)`;
  const range = `${first}:${last}`;
  if (gutterRange === range) return;
  gutterRange = range;
  el.gutterLines.innerHTML = labels.slice(first, last)
    .map((label, index) => {
      if (first + index === header?.index) return '<span class="g--header">หัว</span>';
      if (!label) return '<span></span>';
      const status = state.results[Number(label) - 1]?.status;
      const cls = status && status !== STATUS.VALID ? ` class="g--${status}"` : '';
      return `<span${cls}>${label}</span>`;
    })
    .join('');
}

function dataRows() {
  return state.hasHeader ? state.table.slice(1) : state.table;
}

function totalDataRows() {
  return Math.max(0, state.table.length - (state.hasHeader ? 1 : 0));
}

function desktopResultPageSize() {
  return totalDataRows() > LARGE_BATCH_ROWS ? LARGE_DESKTOP_RESULT_PAGE_SIZE : DESKTOP_RESULT_PAGE_SIZE;
}

function columnName(c) {
  return (state.hasHeader && state.table[0]?.[c]) || '';
}

function isMapEnabled(index) {
  return state.mapOverrides.get(index) ?? state.mapsEnabled;
}

function mapSelection() {
  let total = 0;
  let enabled = 0;
  state.mapRows.forEach((map, index) => {
    if (!map?.link) return;
    total++;
    if (isMapEnabled(index)) enabled++;
  });
  return { total, enabled };
}

function applyMapSelection(rows = dataRows()) {
  state.results = validateMappedRows(rows, state.col, state.mapRows, isMapEnabled);
  invalidateCodes();
}

function invalidateCodes() {
  cancelGeneration();
  state.codes = null;
  state.codesFor = null;
  el.generationError.hidden = true;
}

// ---------- ตั้งค่าและสร้างรหัส ----------

function settings() {
  const { type, size, showText, mask, skip } = appliedSettings;
  return {
    type,
    size,
    preset: PRESETS[size],
    showText,
    mask,
    skipProblems: skip,
  };
}

function targets() {
  return selectTargets(state.results, settings());
}

function renderGenerate() {
  el.settingsSave.disabled = inputLoading || Boolean(state.job || state.exportWorker) || el.importBtn.disabled;
  if (inputLoading || inputFailed) {
    el.mapActions.hidden = true;
    el.topbarAction.hidden = false;
    el.generate.hidden = false;
    el.generate.disabled = true;
    el.generate.setAttribute('aria-busy', String(inputLoading));
    el.generate.textContent = inputLoading ? 'กำลังตรวจข้อมูล…' : 'ตรวจข้อมูลไม่สำเร็จ';
    el.download.hidden = true;
    el.download.disabled = true;
    return;
  }
  const s = settings();
  const duplicates = state.results.filter((r) => r.status === STATUS.DUPLICATE).length;
  el.wrapSkip.hidden = duplicates === 0;
  el.skipText.textContent = `ข้ามค่าที่ซ้ำ (${fmt(duplicates)} รายการ)`;

  const extraCols = exportExtraColumns();
  el.wrapIncludeExtra.hidden = extraCols.length === 0;
  const names = extraCols.map(columnName).filter(Boolean).join(' / ');
  el.includeExtraText.textContent = names
    ? `ใส่คอลัมน์ ${names} ลงในไฟล์ Excel ด้วย`
    : 'ใส่คอลัมน์อื่นที่วางมาลงในไฟล์ Excel ด้วย';

  const n = targets().length;
  const busy = Boolean(state.job);
  const ready = Boolean(state.codes);
  el.topbarAction.hidden = state.table.length === 0;
  el.generate.hidden = ready;
  el.download.hidden = !ready;
  el.generate.disabled = busy || Boolean(state.exportWorker) || el.importBtn.disabled || n === 0;
  el.download.disabled = busy || Boolean(state.exportWorker) || el.importBtn.disabled;
  el.generate.setAttribute('aria-busy', String(busy));
  el.download.setAttribute('aria-busy', String(busy));
  const { total, enabled } = mapSelection();
  el.mapActions.hidden = inputTimer !== null || total === 0;
  el.mapMode.setAttribute('aria-pressed', enabled === 0 ? 'false' : (enabled === total ? 'true' : 'mixed'));
  el.mapText.setAttribute('aria-pressed', String(enabled === 0));
  el.mapModeCount.textContent = total ? `${fmt(enabled)}/${fmt(total)}` : '';
  const typeLabel = { both: 'QR + Barcode', qr: 'QR', barcode: 'Barcode' }[s.type];
  const downloadRows = ready ? exportCount() : s.skipProblems ? n : state.results.length;
  $('settings-badge').textContent = `${typeLabel} · ${s.preset.label}`;
  if (busy) return;

  el.generate.textContent = `สร้างรหัส ${fmt(n)} รายการ`;
  el.downloadText.textContent = `ดาวน์โหลดไฟล์ (${fmt(downloadRows)} แถว)`;
  if (!state.table.length) el.note.textContent = 'วางข้อมูลก่อน แล้วปุ่มนี้จะใช้ได้';
  else if (n === 0 && s.type === 'barcode' && state.results.some(r => r.status === STATUS.VALID && !r.barcode.ok))
    el.note.textContent = 'ข้อมูลชุดนี้สร้างได้เฉพาะ QR เลือก QR หรือ QR + Barcode เพื่อสร้างรหัส';
  else if (n === 0) el.note.textContent = 'ยังไม่มีข้อมูลที่สร้างรหัสได้ แก้รายการที่ต้องแก้ไขก่อน';
  else if (state.codes) el.note.textContent = `สร้างแล้ว ${fmt(state.codes.size)} รายการ แตะที่รหัสในตารางเพื่อดูขนาดจริง`;
  else if (!state.codes) el.note.textContent = '';
}

function extraColumns() {
  return (state.table[0] || []).map((_, c) => c).filter((c) => c !== state.col);
}

function exportExtraColumns() {
  return state.results.some((row) => row.coordinates || row.coordinateText)
    ? (state.table[0] || []).map((_, c) => c)
    : extraColumns();
}

function exportCount() {
  return state.codesFor.skipProblems ? state.codes.size : state.results.length;
}

function normalizeSplitCount(value, limit = MAX_EXPORT_FILES) {
  return Math.min(limit, Math.max(2, Math.floor(Number(value)) || 2));
}

// ชื่อที่ตั้งเองรายไฟล์ (เก็บไว้แม้ลดจำนวนไฟล์ลงแล้วเพิ่มกลับ จนกว่าจะปิดหน้าต่าง)
let partNameValues = [];

function syncPartNames() {
  for (const input of el.partNames.querySelectorAll('input')) partNameValues[Number(input.dataset.index)] = input.value;
}

function selectedExportParts() {
  return el.split.checked && !el.split.disabled ? normalizeSplitCount(el.splitCount.value, Number(el.splitCount.max)) : 1;
}

function customPartNames(parts) {
  return parts > 1 && el.customNames.checked ? partNameValues.slice(0, parts) : [];
}

/** ช่องตั้งชื่อรายไฟล์: เพิ่ม/ลดเท่าจำนวนไฟล์ โดยไม่สร้างช่องเดิมใหม่ (ไม่ให้เคอร์เซอร์หลุดตอนพิมพ์) */
function renderPartNames(parts, defaults) {
  const sizes = splitSizes(exportCount(), parts);
  while (el.partNames.children.length > parts) el.partNames.lastElementChild.remove();
  while (el.partNames.children.length < parts) {
    const i = el.partNames.children.length;
    const item = document.createElement('li');
    const label = document.createElement('label');
    const caption = document.createElement('span');
    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = 100;
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.dataset.index = String(i);
    input.value = partNameValues[i] ?? '';
    label.append(caption, input);
    item.append(label);
    el.partNames.append(item);
  }
  [...el.partNames.children].forEach((item, i) => {
    item.querySelector('span').textContent = `ไฟล์ ${fmt(i + 1)} · ${fmt(sizes[i])} แถว`;
    item.querySelector('input').placeholder = defaults[i].replace(/.xlsx$/, '');
  });
}

function renderExportOptions() {
  const split = el.split.checked;
  const pdf = el.exportPdf.checked;
  el.wrapSplitCount.hidden = !split;
  el.splitCount.disabled = !split;
  el.exportSubmit.textContent = pdf ? 'ดาวน์โหลด PDF' : (split ? 'ดาวน์โหลด ZIP' : 'ดาวน์โหลด Excel');
  if (split) {
    const limit = Number(el.splitCount.max);
    const parts = normalizeSplitCount(el.splitCount.value, limit);
    el.splitDecrease.setAttribute('aria-disabled', String(parts <= Number(el.splitCount.min)));
    el.splitIncrease.setAttribute('aria-disabled', String(parts >= limit));
    el.splitCountHint.textContent = `ไฟล์ละประมาณ ${fmt(Math.ceil(exportCount() / parts))} แถว`;
  }

  syncPartNames();
  const parts = selectedExportParts();
  const ext = pdf ? 'pdf' : 'xlsx';
  const base = el.exportFileName.value;
  el.exportFileExt.textContent = parts > 1 ? '.zip' : `.${ext}`;
  el.wrapCustomNames.hidden = parts < 2;
  const custom = parts > 1 && el.customNames.checked;
  el.partNames.hidden = !custom;
  const names = exportNames({ base, custom: customPartNames(parts), count: parts, ext });
  if (custom) renderPartNames(parts, exportNames({ base, count: parts, ext }).files);
  if (parts < 2) {
    el.exportFileNameHint.textContent = `จะได้ไฟล์ ${names.files[0]}`;
  } else if (custom) {
    el.exportFileNameHint.textContent = `จะได้ ${names.archive} · ช่องที่เว้นว่างใช้ชื่อนี้ตามด้วยเลขลำดับ`;
  } else {
    el.exportFileNameHint.textContent = `จะได้ ${names.archive} ข้างในเป็น ${names.files[0]} ถึง ${names.files.at(-1)}`;
  }
}

function openExportOptions() {
  if (inputTimer !== null) readInput();
  if (inputLoading || inputFailed || !state.codes || state.job || state.exportWorker || el.importBtn.disabled || el.exportDialog.open) return;
  const rows = exportCount();
  const limit = Math.min(MAX_EXPORT_FILES, rows);
  el.exportRowCount.textContent = `${fmt(rows)} แถว`;
  el.split.disabled = limit < 2;
  el.exportSplitDescription.textContent = el.split.disabled
    ? 'ต้องมีอย่างน้อย 2 แถว'
    : 'รวมไฟล์ Excel ไว้ใน ZIP เดียว';
  const preferPdf = Boolean(inAppBrowser());
  el.split.checked = !preferPdf && !el.split.disabled && exportPreference.split;
  el.exportSingle.checked = !preferPdf && !el.split.checked;
  el.exportPdf.checked = preferPdf;
  el.splitCount.max = String(Math.max(2, limit));
  el.splitCount.value = String(normalizeSplitCount(exportPreference.splitCount, Number(el.splitCount.max)));
  const base = defaultBaseName();
  el.exportFileName.value = base;
  el.exportFileName.placeholder = base;
  el.customNames.checked = false;
  partNameValues = [];
  el.partNames.replaceChildren();
  renderExportOptions();
  el.exportDialog.showModal();
  el.exportForm.querySelector('input[name="export-format"]:checked').focus({ preventScroll: true });
}

function updateExportProgress(percent, phase = 'build', part = 1, parts = 1) {
  const label = {
    build: 'กำลังสร้างไฟล์ Excel…',
    pdf: 'กำลังสร้างไฟล์ PDF…',
    compress: 'กำลังบีบอัดไฟล์ Excel…',
    zip: 'กำลังรวมไฟล์เป็น ZIP…',
  }[phase];
  const status = parts > 1 && phase !== 'zip' ? `${label} ${fmt(part)}/${fmt(parts)}` : label;
  if (el.exportStatus.textContent !== status) el.exportStatus.textContent = status;
  el.exportPercent.textContent = `${percent}%`;
  el.exportProgress.setAttribute('aria-valuenow', String(percent));
  el.exportProgressFill.style.transform = `scaleX(${percent / 100})`;
}

function finishExport(message) {
  state.exportWorker?.terminate();
  state.exportWorker = null;
  el.exportStatus.textContent = message;
  el.exportPercent.hidden = true;
  el.exportProgress.hidden = true;
  el.exportAction.textContent = 'ปิด';
  renderGenerate();
}

let readyExport = null;

function resetExportActions() {
  const url = readyExport?.url;
  // A browser may still be reading the file when the user closes the toast.
  if (url) setTimeout(() => URL.revokeObjectURL(url), 60_000);
  readyExport = null;
  el.exportFile.hidden = true;
  el.exportFile.removeAttribute('href');
  el.exportShare.hidden = true;
  el.exportOpenBrowser.hidden = true;
  el.exportFilename.hidden = true;
  el.exportRecovery.hidden = true;
  el.exportRecovery.open = false;
  el.exportCopyStatus.textContent = '';
}

function showReadyExport(data, format, sourceText) {
  const app = inAppBrowser();
  const kind = data.parts > 1 ? 'ZIP' : (format === 'pdf' ? 'PDF' : 'Excel');
  const label = data.parts > 1 ? `${kind} (${fmt(data.parts)} ไฟล์)` : `${kind} (${fmt(data.count)} แถว)`;
  const file = shareableExportFile(data.blob, data.name);
  let url;
  try {
    url = exportDownloadUrl(data.blob);
    el.exportFile.href = url;
    el.exportFile.download = data.name;
    el.exportFile.hidden = false;
  } catch {
    // Sharing and opening the site in another browser can still work.
    el.exportRecovery.open = true;
  }
  readyExport = { url, file, sourceText };
  el.exportFilename.textContent = data.name;
  el.exportFilename.hidden = false;
  el.exportShare.hidden = !file;
  el.exportRecovery.hidden = false;
  const browserUrl = [document.documentElement.dataset.appUrl, document.referrer, location.href]
    .map((value) => externalBrowserUrl(value, app)).find(Boolean);
  if (browserUrl) {
    el.exportOpenBrowser.href = browserUrl;
    el.exportOpenBrowser.hidden = false;
  }

  finishExport(`สร้างไฟล์ ${label} เสร็จแล้ว`);
  if (url && el.exportToast.contains(document.activeElement)) el.exportFile.focus({ preventScroll: true });

  if (!app) {
    try {
      startExportDownload(data.blob, data.name);
    } catch {
      el.exportRecovery.open = true;
    }
  }
}

function download(parts, format, names = {}) {
  if (inputLoading || inputFailed || !state.codes || state.job || state.exportWorker) return;
  const s = state.codesFor;
  const sourceText = el.paste.value;
  const extraCols = exportExtraColumns();
  const exportData = {
    results: state.results,
    source: dataRows(),
    extraCols,
    codes: state.codes,
    skipProblems: s.skipProblems,
    includeExtra: appliedSettings.includeExtra,
  };
  const extraHeaders = extraCols.map((c) => columnName(c) || `คอลัมน์ ${colLetter(c)}`);
  const hasMaps = state.results.some((r, i) => r.coordinates && state.codes.has(i));
  const hasCoordinateText = state.results.some((r, i) => r.coordinateText && state.codes.has(i));
  const hasOrdinaryData = state.results.some((r, i) => !r.coordinates && !r.coordinateText && state.codes.has(i));
  const hasNormalCodes = hasCoordinateText || hasOrdinaryData;
  let valueHeader = columnName(state.col);
  if (hasMaps) valueHeader = hasNormalCodes ? 'ข้อมูล / ลิงก์ Google Maps' : 'ลิงก์ Google Maps';
  else if (hasCoordinateText) valueHeader = hasOrdinaryData ? 'ข้อมูล / พิกัด' : 'พิกัด';
  const moveFocus = document.activeElement === el.download;
  resetExportActions();
  el.exportToast.hidden = false;
  el.exportPercent.hidden = false;
  el.exportProgress.hidden = false;
  el.exportAction.textContent = 'ยกเลิก';
  updateExportProgress(0, format === 'pdf' ? 'pdf' : 'build');
  const errorMessage = 'สร้างไฟล์ไม่สำเร็จ ลองดาวน์โหลดอีกครั้ง';
  try {
    const worker = new ExportWorker();
    state.exportWorker = worker;
    worker.onmessage = ({ data }) => {
      if (state.exportWorker !== worker) return;
      if (data.type === 'progress') {
        updateExportProgress(data.percent, data.phase, data.part, data.parts);
      } else if (data.type === 'complete') {
        showReadyExport(data, format, sourceText);
      } else {
        finishExport(errorMessage);
      }
    };
    worker.onerror = () => {
      if (state.exportWorker === worker) finishExport(errorMessage);
    };
    worker.postMessage({
      exportData,
      parts,
      format,
      names,
      options: { extraHeaders, valueHeader, hasQr: hasMaps || s.type !== 'barcode', hasBarcode: hasNormalCodes && s.type !== 'qr' },
    });
    renderGenerate();
  } catch {
    finishExport(errorMessage);
  }
  if (moveFocus) el.exportAction.focus({ preventScroll: true });
}

function updateGenerationProgress(done, total, chunk, chunks) {
  const fraction = done / total;
  const percent = Math.floor(fraction * 100);
  const count = `${fmt(done)} จาก ${fmt(total)} รายการ`;
  const batch = chunks > 1 ? `ชุดที่ ${fmt(chunk)} จาก ${fmt(chunks)}` : '';
  el.progressText.textContent = `${percent}%`;
  el.progressCount.textContent = count;
  el.generationBatch.textContent = batch;
  el.generationBatch.hidden = !batch;
  el.progressBar.setAttribute('aria-valuenow', String(percent));
  el.progressBar.setAttribute('aria-valuetext', batch ? `${count} · ${batch}` : count);
  el.progressFill.style.transform = `scaleX(${fraction})`;
}

function cancelGeneration() {
  const job = state.job;
  if (!job || job.cancelled) return;
  job.cancelled = true;
  job.releaseFontWait();
  el.cancel.setAttribute('aria-disabled', 'true');
  el.generationMessage.textContent = 'กำลังยกเลิก…';
}

async function generate(trigger = document.activeElement, { fromSettings = false } = {}) {
  if (state.job || state.exportWorker || el.importBtn.disabled) return;
  if (inputTimer !== null) readInput();
  if (inputLoading || inputFailed) return;
  const s = settings();
  const list = targets();
  if (!list.length) {
    state.codes = null;
    state.codesFor = null;
    render();
    return;
  }

  const previous = state.imageCache;
  const sameSize = previous?.size === s.size;
  const sameBarcodeText = sameSize && previous.showText === s.showText &&
    (!s.showText || previous.mask === s.mask);
  const qr = sameSize ? previous.qr : new Map();
  const barcode = sameBarcodeText ? previous.barcode : new Map();
  const codes = new Map();
  const pending = [];
  for (const t of list) {
    const entry = {};
    const type = t.type ?? s.type;
    const wantQr = type !== 'barcode';
    const wantBarcode = type !== 'qr' && t.barcodeOk;
    if (wantQr && qr.has(t.value)) entry.qr = qr.get(t.value);
    if (wantBarcode && barcode.has(t.value)) entry.barcode = barcode.get(t.value);
    codes.set(t.index, entry);
    if ((wantQr && !entry.qr) || (wantBarcode && !entry.barcode)) pending.push(t);
  }

  el.generationError.hidden = true;
  if (!pending.length && !fromSettings) {
    state.codes = codes;
    state.codesFor = s;
    render();
    if (trigger === el.generate) el.download.focus({ preventScroll: true });
    return;
  }

  const job = { cancelled: false };
  const cancelled = new Promise((resolve) => { job.releaseFontWait = resolve; });
  state.job = job;
  el.generationTitle.textContent = fromSettings ? 'กำลังอัปเดตรหัส' : 'กำลังสร้างรหัส';
  el.generationMessage.textContent = fromSettings
    ? 'กำลังใช้การตั้งค่าใหม่กับข้อมูลชุดนี้'
    : 'รอให้สร้างรหัสเสร็จ หรือกดยกเลิก';
  el.cancel.removeAttribute('aria-disabled');
  const cachedCount = list.length - pending.length;
  const progressTotal = fromSettings ? list.length : pending.length;
  const chunks = Math.max(1, Math.ceil(pending.length / GENERATION_CHUNK_SIZE));
  updateGenerationProgress(pending.length && fromSettings ? cachedCount : 0, progressTotal, 1, chunks);
  el.note.textContent = '';

  let failed = false;
  try {
    el.generationDialog.showModal();
    renderGenerate();
    // ให้โมดัลขึ้นก่อนเริ่มงาน และให้ฟอนต์พร้อมก่อนวาด Barcode
    const painted = new Promise((resolve) => setTimeout(resolve, 24));
    const needsBarcode = s.type !== 'qr' && pending.some((t) => t.barcodeOk && !codes.get(t.index).barcode);
    const fontReady = needsBarcode
      ? document.fonts.load(`500 ${s.preset.fontSize}px "Chakra Petch"`).catch(() => {})
      : Promise.resolve();
    await Promise.race([cancelled, Promise.all([painted, fontReady])]);
    if (!job.cancelled && pending.length) {
      const progress = fromSettings
        ? (done, _total, chunk, count) => updateGenerationProgress(cachedCount + done, progressTotal, chunk, count)
        : updateGenerationProgress;
      await generateAll(pending, s, progress, job, { chunkSize: GENERATION_CHUNK_SIZE, out: codes });
    }
    if (!job.cancelled) {
      if (!pending.length) updateGenerationProgress(list.length, list.length, 1, 1);
      for (const t of pending) {
        const entry = codes.get(t.index);
        if (entry.qr) qr.set(t.value, entry.qr);
        if (entry.barcode) barcode.set(t.value, entry.barcode);
      }
      state.imageCache = { size: s.size, showText: s.showText, mask: s.mask, qr, barcode };
      state.codes = codes;
      state.codesFor = s;
    }
  } catch {
    failed = true;
  } finally {
    state.job = null;
    try {
      render();
      if (failed && !job.cancelled) {
        el.generationError.hidden = false;
        el.generationError.textContent = fromSettings
          ? 'บันทึกการตั้งค่าแล้ว แต่อัปเดตรหัสไม่สำเร็จ ลองกดสร้างรหัสอีกครั้ง'
          : 'สร้างรหัสไม่สำเร็จ ลองกดสร้างรหัสอีกครั้ง';
      }
    } finally {
      el.generationDialog.close();
    }
  }
  const nextFocus = trigger === el.generate && state.codes ? el.download : trigger;
  nextFocus?.focus({ preventScroll: true });
}

// ---------- แสดงผล ----------

function renderOptions() {
  const width = state.table[0]?.length ?? 0;
  el.wrapHasHeader.hidden = width === 0;
  el.options.hidden = width === 0;
  el.fieldColumn.hidden = width === 0;
  el.column.disabled = width < 2;
  el.hasHeader.checked = state.hasHeader;
  el.mapColumnsToggle.hidden = width < 2;
  el.mapColumns.hidden = width < 2 || el.mapColumnsToggle.getAttribute('aria-expanded') !== 'true';

  const head = state.table[0] || [];
  const sampleRow = state.table[state.hasHeader ? 1 : 0] || [];
  const columnLabels = head.map((_, c) => {
    const hint = state.hasHeader ? head[c] : sampleRow[c];
    return hint ? `คอลัมน์ ${colLetter(c)}: ${hint.slice(0, 24)}` : `คอลัมน์ ${colLetter(c)}`;
  });
  const options = columnLabels.map((label, c) => `<option value="${c}">${escapeHtml(label)}</option>`);
  el.column.innerHTML = options.join('');
  el.column.value = String(state.col);
  if (width >= 2) {
    const detected = state.mapSource;
    const latitude = detected?.column ?? state.col;
    const autoColumn = detected && !state.manualMapSource ? ` · ${columnLabels[latitude]}` : '';
    el.mapLatitude.innerHTML = `<option value="">ตรวจอัตโนมัติ${escapeHtml(autoColumn)}</option>` + options.join('');
    el.mapLatitude.value = state.manualMapSource ? latitude : '';
    el.longitude.innerHTML = '<option value="">อยู่ในคอลัมน์เดียวกัน</option>' + options.filter((_, c) => c !== latitude).join('');
    el.longitude.value = detected?.longitude ?? '';
    el.mapCoordinateExample.hidden = detected?.longitude != null;
    el.mapCoordinateExample.textContent = el.mapCoordinateExample.hidden ? '' : 'เลือกคอลัมน์ลองจิจูดถ้าพิกัดอยู่คนละคอลัมน์';
  }
}

function valueHtml(r) {
  if (r.status === STATUS.EMPTY) return '<span class="value value--none">ว่าง</span>';
  const invalid = r.status === STATUS.SCIENTIFIC || r.status === STATUS.INVALID_COORDINATES;
  const text = r.coordinates?.replace(',', ', ') ?? (invalid ? r.raw : r.value);
  return `<span class="value${invalid ? ' value--raw' : ''}" title="${escapeHtml(text)}">${escapeHtml(text)}</span>`;
}

function codesHtml(index, qrLabel) {
  const c = state.codes.get(index);
  if (!c) return '<td class="ledger__codes" role="cell"><span class="codes-none">ไม่ได้สร้าง</span></td>';
  const bcW = c.barcode && c.barcode.h ? Math.max(88, Math.min(170, Math.round((c.barcode.w * 38) / c.barcode.h))) : 120;
  return `<td class="ledger__codes" role="cell"><button type="button" class="codes" data-index="${index}" aria-label="ดูรหัสของแถว ${index + 1} ขนาดจริง">
    ${c.qr ? `<span class="codes__preview"><img class="codes__qr" data-kind="qr" width="48" height="48" alt="" /><span>${qrLabel}</span></span>` : ''}
    ${c.barcode ? `<span class="codes__preview"><span class="codes__barcode" style="--bc-w:${bcW}px">${c.barcode.svg}</span><span>Barcode</span></span>` : ''}
  </button></td>`;
}

function rowHtml(r, index, source, extraCols, wantBarcode) {
  const d = describeStatus(r);
  const extraTds = extraCols
    .map((c) => {
      const text = escapeHtml(source[c] ?? '');
      const label = escapeHtml(columnName(c) || `คอลัมน์ ${colLetter(c)}`);
      return `<td class="ledger__extra-cell" role="cell" title="${text}">
        <span class="ledger__cell-label" aria-hidden="true">${label}</span><span class="ledger__cell-value">${text}</span>
      </td>`;
    })
    .join('');
  const ok = r.status === STATUS.VALID;
  const hasMap = Boolean(state.mapRows[index]?.link);
  const enabled = hasMap && isMapEnabled(index);
  const mapButton = hasMap ? `<button type="button" class="btn map-row-toggle" data-map-index="${index}"
    aria-label="QR แผนที่ของแถว ${index + 1}" aria-pressed="${enabled}"
    title="${enabled ? 'ใช้พิกัดเป็นข้อความในแถวนี้' : 'ทำเป็นลิงก์แผนที่ในแถวนี้'}">${ICONS['map-pin']}</button>` : '';
  let qrOnly = '';
  if (wantBarcode && (ok || r.status === STATUS.DUPLICATE)) {
    qrOnly = r.coordinates ? MAP_BARCODE_NOTE : barcodeNote(r.barcode);
  }
  const compactStatus = ok && !d.detail && !qrOnly && !hasMap;
  const value = hasMap ? `<div class="mapped-value">${mapButton}${valueHtml(r)}</div>` : valueHtml(r);
  return `<tr class="row row--${r.status}${ok ? '' : ' row--problem'}" role="row">
    <td class="ledger__no" role="cell">${index + 1}</td>
    <td class="ledger__serial" role="cell">${value}</td>
    ${extraTds}
    ${state.codes ? codesHtml(index, r.coordinates ? 'QR แผนที่' : 'QR') : ''}
    <td class="ledger__stub${compactStatus ? ' ledger__stub--compact' : ''}" role="cell">
      <span class="stub">
        <span class="mark mark--${r.status}">${ICONS[r.status] ?? ICONS.format}</span>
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
  if (total > LARGE_BATCH_ROWS) {
    parts.push(alertHtml('info', `ข้อมูล ${fmt(total)} แถว`,
      `ระบบตรวจครบทุกแถวและสร้างรหัสเป็นชุดละ ${fmt(GENERATION_CHUNK_SIZE)} รายการ การสร้างรหัสและเตรียมไฟล์ Excel อาจใช้เวลานานขึ้น`));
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

function animatePasteIntoWorkspace(start) {
  const end = el.pasteBox.getBoundingClientRect();
  if (!end.width || !end.height) return;

  // Move the live editor across panes so typing and focus continue during the transition.
  el.workbench.classList.add('is-entering-workspace');
  const animation = el.pasteBox.animate([
    {
      transform: `translate(${start.left - end.left}px, ${start.top - end.top}px) scale(${start.width / end.width}, ${start.height / end.height})`,
    },
    { transform: 'none' },
  ], {
    duration: 420,
    easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
  });
  const settle = () => el.workbench.classList.remove('is-entering-workspace');
  animation.finished.then(settle, settle);
}

let resultExit = null;

function showResults(hasData) {
  if (hasData) {
    resultExit?.cancel();
    resultExit = null;
    el.empty.hidden = true;
    el.result.hidden = false;
    el.result.inert = false;
    return;
  }

  if (el.result.hidden || resultExit) return;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const { opacity, transform } = getComputedStyle(el.result);
  el.result.inert = true;
  const exit = el.result.animate([
    { opacity, transform },
    { opacity: 0, transform: reducedMotion ? 'none' : 'translateY(12px)' },
  ], {
    duration: reducedMotion ? 120 : 220,
    easing: 'ease-out',
    fill: 'forwards',
  });
  resultExit = exit;
  exit.onfinish = () => {
    if (resultExit !== exit) return;
    el.result.hidden = true;
    el.empty.hidden = false;
    resultExit = null;
    exit.cancel();
  };
}

function render({ animateIntro = true } = {}) {
  const has = state.table.length > 0;
  const start = animateIntro && has && el.workbench.classList.contains('is-intro') &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ? el.pasteBox.getBoundingClientRect()
    : null;
  if (has) state.hasUsedWorkspace = true;
  const showIntro = !state.hasUsedWorkspace;
  el.workbench.classList.toggle('is-intro', showIntro);
  const importContainer = showIntro ? el.emptyImport : el.pasteTools;
  if (el.importBtn.parentElement !== importContainer) {
    importContainer.prepend(el.importBtn);
  }
  el.paste.classList.toggle('has-data', has);
  showResults(has);
  el.resultActions.hidden = !has;
  $('btn-trim').hidden = !has;
  el.clear.hidden = !has && state.undoText === null;
  if (state.undoText !== null && !has) {
    el.clear.innerHTML = `<span class="icon">${ICONS.undo}</span>`;
    el.clear.setAttribute('aria-label', 'เลิกทำการล้าง');
    el.clear.dataset.tooltip = 'เลิกทำการล้าง';
    el.clear.classList.add('btn--icon-only', 'is-undo');
  } else {
    el.clear.innerHTML = `<span class="icon">${ICONS.trash}</span>`;
    el.clear.setAttribute('aria-label', 'ล้างข้อมูล');
    el.clear.dataset.tooltip = 'ล้างข้อมูล';
    el.clear.classList.add('btn--icon-only');
    el.clear.classList.remove('is-undo');
  }

  const total = totalDataRows();
  const from = state.importedFrom
    ? ` จาก ${state.importedFrom.name}${state.importedFrom.sheet ? ` (ชีต ${state.importedFrom.sheet})` : ''}`
    : '';
  el.count.textContent = has
    ? `${fmt(total)} แถว${state.hasHeader ? ' (ไม่นับหัวตาราง)' : ''}${from}`
    : 'ยังไม่มีข้อมูล';
  el.count.title = el.count.textContent;
  renderGenerate();
  if (!has) {
    state.resultPage = 0;
    return;
  }
  el.thCodes.hidden = !state.codes;

  const type = settings().type;
  const wantBarcode = type !== 'qr';
  const counts = {};
  let qrOnly = 0;
  let mapQrOnly = 0;
  for (const r of state.results) {
    counts[r.status] = (counts[r.status] || 0) + 1;
    if (!wantBarcode) continue;
    if (r.coordinates) mapQrOnly++;
    else if (r.status === STATUS.VALID && !r.barcode.ok) qrOnly++;
  }
  const valid = counts[STATUS.VALID] || 0;
  const problem = state.results.length - valid;
  $('count-all').textContent = fmt(state.results.length);
  $('count-valid').textContent = fmt(valid);
  $('count-problem').textContent = fmt(problem);
  $('btn-copy-problems').hidden = problem === 0;

  const order = [STATUS.DUPLICATE, STATUS.INVALID_COORDINATES, STATUS.SCIENTIFIC, STATUS.TOOLONG, STATUS.EMPTY];
  const names = {
    [STATUS.DUPLICATE]: 'ซ้ำ',
    [STATUS.INVALID_COORDINATES]: 'อ่านพิกัดไม่ได้',
    [STATUS.SCIENTIFIC]: 'ถูก Excel แปลงเป็น E+',
    [STATUS.TOOLONG]: 'ยาวเกิน QR',
    [STATUS.EMPTY]: 'ว่าง',
  };
  const tallies = order
    .filter((s) => counts[s])
    .map((s) => `<span class="tally tally--${s}"><span class="mark mark--${s}">${ICONS[s] ?? ICONS.format}</span>${names[s]} ${fmt(counts[s])}</span>`);
  if (qrOnly) tallies.push(`<span class="tally"><span class="mark mark--info">${ICONS.info}</span>ได้เฉพาะ QR ${fmt(qrOnly)}</span>`);
  if (mapQrOnly) tallies.push(`<span class="tally"><span class="mark mark--info">${ICONS.info}</span>ลิงก์แผนที่ ${fmt(mapQrOnly)} แถวสร้างได้เฉพาะ QR</span>`);
  // เลือก Barcode อย่างเดียวแต่มีแถวที่ได้แค่ QR (ภาษาไทย/ยาว/ลิงก์แผนที่) = ยังไม่ใช่ทุกแถวพร้อม
  if (!problem && valid && !(type === 'barcode' && (qrOnly || mapQrOnly))) tallies.unshift(`<span class="tally tally--valid"><span class="mark mark--valid">${ICONS.valid}</span>ทุกแถวพร้อมสร้าง</span>`);
  el.breakdown.innerHTML = tallies.join('');

  renderAlerts(counts);

  const extraCols = extraColumns();
  el.thSerial.textContent = columnName(state.col) || 'ข้อมูล';
  const headRow = el.thSerial.parentElement;
  headRow.querySelectorAll('.ledger__extra-th').forEach((th) => th.remove());
  for (const c of extraCols) {
    const th = document.createElement('th');
    th.scope = 'col';
    th.className = 'ledger__extra-th';
    th.textContent = columnName(c) || `คอลัมน์ ${colLetter(c)}`;
    headRow.insertBefore(th, el.thCodes);
  }

  renderResultRows(extraCols, wantBarcode);
  updateEditorStatus();
  if (start?.width && start.height) animatePasteIntoWorkspace(start);
}

function renderResultRows(extraCols = extraColumns(), wantBarcode = settings().type !== 'qr') {
  const matching = [];
  state.results.forEach((result, index) => {
    if (state.filter === 'all' || (state.filter === 'valid') === (result.status === STATUS.VALID)) {
      matching.push(index);
    }
  });
  const pageSize = mobileResults.matches ? MOBILE_RESULT_PAGE_SIZE : desktopResultPageSize();
  const pageCount = Math.max(1, Math.ceil(matching.length / pageSize));
  state.resultPage = Math.max(0, Math.min(state.resultPage, pageCount - 1));
  const start = state.resultPage * pageSize;
  const shown = matching.slice(start, start + pageSize);
  el.ledgerPagination.hidden = pageCount === 1;
  el.ledgerPrev.disabled = state.resultPage === 0;
  el.ledgerNext.disabled = state.resultPage === pageCount - 1;
  if (!el.ledgerPagination.hidden) {
    el.ledgerRange.textContent = `${fmt(start + 1)}–${fmt(start + shown.length)} จาก ${fmt(matching.length)}`;
  }

  const source = dataRows();
  el.rows.innerHTML = shown.map((i) => rowHtml(state.results[i], i, source[i], extraCols, wantBarcode)).join('');
  // ใส่ภาพทีหลังผ่าน DOM: เร็วกว่าให้ browser parse data URL หลาย MB ใน HTML
  if (state.codes) {
    el.rows.querySelectorAll('.codes').forEach((btn) => {
      const c = state.codes.get(Number(btn.dataset.index));
      btn.querySelectorAll('img').forEach((img) => (img.src = c[img.dataset.kind].url));
    });
  }
  el.filters.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.filter === state.filter)));
  el.filterEmpty.hidden = matching.length > 0;
  el.filterEmpty.textContent = state.filter === 'problem' ? 'ไม่มีรายการที่ต้องแก้ไข' : 'ยังไม่มีรายการที่พร้อมสร้าง';
}

// ---------- เหตุการณ์ ----------

function resetInputSource() {
  state.undoText = null;
  state.importedFrom = null;
  el.importError.hidden = true;
}

el.paste.addEventListener('input', (e) => {
  clearTimeout(inputTimer);
  el.mapActions.hidden = true;
  const fromPaste = e.inputType === 'insertFromPaste';
  freshInputPending ||= fromPaste || state.table.length === 0 || Boolean(inputTask?.fresh);
  cancelInputTask();
  resetInputSource();
  if (fromPaste) {
    readInput();
    return;
  }
  if (inputLoading || el.paste.value.length >= BACKGROUND_INPUT_LENGTH) setInputLoading(true);
  else {
    lineInfo = inputLineInfo(el.paste.value, state.hasHeader);
    renderGutter();
  }
  inputTimer = setTimeout(readInput, 250);
});

document.addEventListener('paste', (e) => {
  if (e.defaultPrevented || app.inert || findModal.open) return;
  const inEditor = e.target === el.paste;
  if (!inEditor && (!el.workbench.classList.contains('is-intro') ||
    (e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable]')))) return;

  const text = e.clipboardData?.getData('text/plain');
  if (!text) return;
  const { value, selectionStart, selectionEnd } = el.paste;
  const nextLength = value.length - (selectionEnd - selectionStart) + text.length;
  if (inEditor && nextLength < BACKGROUND_INPUT_LENGTH) return;

  e.preventDefault();
  el.paste.focus({ preventScroll: true });
  if (nextLength < BACKGROUND_INPUT_LENGTH) {
    el.paste.setRangeText(text, selectionStart, selectionEnd, 'end');
    el.paste.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste' }));
    return;
  }

  const normalized = text.replace(/\r\n?/g, '\n');
  const nextText = value.slice(0, selectionStart) + normalized + value.slice(selectionEnd);
  resetInputSource();
  readInput({ fresh: true, pasteEdit: { text: nextText, caret: selectionStart + normalized.length } });
});

function refreshInputResults() {
  readInput();
}

function setMapLinkMode(makeLinks) {
  if (inputTimer !== null) readInput();
  if (inputLoading || inputFailed) return;
  const { total, enabled } = mapSelection();
  if (!total || enabled === (makeLinks ? total : 0)) return;
  state.mapsEnabled = makeLinks;
  state.mapOverrides.clear();
  applyMapSelection();
  render();
  renderGutter();
}

el.mapMode.addEventListener('click', () => setMapLinkMode(true));
el.mapText.addEventListener('click', () => setMapLinkMode(false));

el.column.addEventListener('change', () => {
  state.col = Number(el.column.value);
  refreshInputResults();
});

el.mapColumnsToggle.addEventListener('click', () => {
  const expanded = el.mapColumns.hidden;
  el.mapColumnsToggle.setAttribute('aria-expanded', String(expanded));
  el.mapColumns.hidden = !expanded;
});

el.mapLatitude.addEventListener('change', () => {
  state.manualMapSource = el.mapLatitude.value !== '';
  if (state.manualMapSource) {
    const column = Number(el.mapLatitude.value);
    const longitude = state.mapSource?.longitude ?? null;
    state.mapSource = { column, longitude: column === longitude ? null : longitude };
  }
  refreshInputResults();
});

el.longitude.addEventListener('change', () => {
  state.manualMapSource = true;
  state.mapSource = {
    column: state.mapSource?.column ?? state.col,
    longitude: el.longitude.value === '' ? null : Number(el.longitude.value),
  };
  refreshInputResults();
});

el.hasHeader.addEventListener('change', () => {
  state.hasHeader = el.hasHeader.checked;
  refreshInputResults();
});

el.paste.addEventListener('scroll', () => {
  renderGutterViewport();
  updatePasteHeaderPreview();
});

el.paste.addEventListener('selectionchange', updatePasteHeaderPreview);
el.paste.addEventListener('focus', updatePasteHeaderPreview);
el.paste.addEventListener('blur', updatePasteHeaderPreview);
new ResizeObserver(queueGutterResize).observe(el.paste);

el.filters.forEach((b) =>
  b.addEventListener('click', () => {
    state.filter = b.dataset.filter;
    state.resultPage = 0;
    renderResultRows();
  }),
);

function changeResultPage(offset) {
  state.resultPage += offset;
  renderResultRows();
  el.ledger.scrollTop = 0;
  el.ledger.focus({ preventScroll: true });
  el.ledger.scrollIntoView({ block: 'start' });
}

el.ledgerPrev.addEventListener('click', () => changeResultPage(-1));
el.ledgerNext.addEventListener('click', () => changeResultPage(1));
mobileResults.addEventListener('change', () => {
  if (!state.table.length) return;
  const desktopSize = desktopResultPageSize();
  const previousSize = mobileResults.matches ? desktopSize : MOBILE_RESULT_PAGE_SIZE;
  const nextSize = mobileResults.matches ? MOBILE_RESULT_PAGE_SIZE : desktopSize;
  state.resultPage = Math.floor(state.resultPage * previousSize / nextSize);
  renderResultRows();
});

const pageJumps = $('page-jumps');
const jumpUp = $('jump-up');
const jumpDown = $('jump-down');

function updatePageJumps() {
  const page = document.scrollingElement;
  const contentEnd = el.workbench.getBoundingClientRect().bottom + page.scrollTop;
  pageJumps.hidden = !stackedWorkspace.matches || !state.table.length || contentEnd <= page.clientHeight + 1;
  if (pageJumps.hidden) return;

  jumpUp.setAttribute('aria-disabled', String(page.scrollTop <= 1));
  jumpDown.setAttribute('aria-disabled', String(page.scrollHeight - page.clientHeight - page.scrollTop <= 1));
}

for (const button of [jumpUp, jumpDown]) {
  button.addEventListener('click', () => {
    if (button.getAttribute('aria-disabled') === 'true') return;
    window.scrollTo({
      top: button === jumpUp ? 0 : document.scrollingElement.scrollHeight,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  });
}

window.addEventListener('scroll', updatePageJumps, { passive: true });
stackedWorkspace.addEventListener('change', updatePageJumps);
new ResizeObserver(() => requestAnimationFrame(updatePageJumps)).observe(el.workbench);

const topbar = document.querySelector('.topbar');
let lastTopbarScroll = 0;

function updateTopbarOnScroll() {
  const page = document.scrollingElement;
  const position = Math.max(0, Math.min(page.scrollTop, page.scrollHeight - page.clientHeight));
  if (!stackedWorkspace.matches || position <= topbar.offsetHeight) {
    topbar.classList.remove('is-tucked');
  } else if (Math.abs(position - lastTopbarScroll) >= 8) {
    topbar.classList.toggle('is-tucked', position > lastTopbarScroll);
  } else {
    return;
  }
  lastTopbarScroll = position;
}

window.addEventListener('scroll', updateTopbarOnScroll, { passive: true });
stackedWorkspace.addEventListener('change', updateTopbarOnScroll);
new ResizeObserver(() => {
  requestAnimationFrame(() => {
    document.documentElement.style.setProperty('--topbar-height', `${topbar.offsetHeight}px`);
  });
}).observe(topbar);

// ---------- นำเข้าไฟล์ (อ่านในเครื่อง ไม่ส่งไฟล์ไปที่ใด) ----------

async function importFile(file) {
  if (!file || state.job) return;
  el.importError.hidden = true;
  el.importBtn.disabled = true;
  el.importBtn.dataset.tooltip = 'กำลังอ่านไฟล์…';
  el.importLabel.textContent = el.importBtn.dataset.tooltip;
  renderGenerate();
  try {
    const { rows, sheet, layout } = await readImportFile(file);
    el.paste.value = rowsToTsv(rows);
    state.importedFrom = { name: file.name, sheet };
    state.undoText = null;
    state.filter = 'all';
    readInput({ fresh: true, layout });
  } catch (err) {
    el.importError.textContent = `นำเข้า ${file.name} ไม่สำเร็จ: ${err.message}`;
    el.importError.hidden = false;
  } finally {
    el.importBtn.disabled = false;
    el.importBtn.dataset.tooltip = el.importBtn.getAttribute('aria-label');
    el.importLabel.textContent = el.importBtn.dataset.tooltip;
    el.fileInput.value = ''; // ให้เลือกไฟล์เดิมซ้ำได้
    renderGenerate();
  }
}

el.importBtn.addEventListener('click', () => el.fileInput.click());
el.fileInput.addEventListener('change', () => importFile(el.fileInput.files[0]));

// แสดงตำแหน่งวางไฟล์ตั้งแต่ลากเข้าหน้าเว็บ
let fileDragTarget = null;

function clearFileDrag() {
  fileDragTarget = null;
  el.pasteBox.classList.remove('is-file-drag', 'is-dragover');
}

document.addEventListener('dragenter', (e) => {
  if (!e.dataTransfer?.types.includes('Files') || el.importBtn.disabled || state.job) return;
  fileDragTarget = e.target;
  el.pasteBox.classList.add('is-file-drag');
});

document.addEventListener('dragover', (e) => {
  if (!e.dataTransfer?.types.includes('Files')) return;
  e.preventDefault();
  const canImport = !el.importBtn.disabled && !state.job;
  const canDrop = canImport && el.pasteBox.contains(e.target);
  fileDragTarget = e.target;
  e.dataTransfer.dropEffect = canDrop ? 'copy' : 'none';
  el.pasteBox.classList.toggle('is-file-drag', canImport);
  el.pasteBox.classList.toggle('is-dragover', canDrop);
});

document.addEventListener('dragleave', (e) => {
  if (e.target === fileDragTarget && !e.relatedTarget) clearFileDrag();
});
document.addEventListener('dragend', clearFileDrag);

document.addEventListener('drop', (e) => {
  clearFileDrag();
  const files = e.dataTransfer?.files;
  if (!files?.length) return; // ลากข้อความมาวาง: ให้ browser จัดการตามปกติ
  e.preventDefault();
  if (!el.importBtn.disabled && el.pasteBox.contains(e.target)) importFile(files[0]);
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
    try {
      ta.select();
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      ta.remove();
    }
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

el.generate.addEventListener('click', () => generate(el.generate));
el.download.addEventListener('click', openExportOptions);
el.exportForm.addEventListener('input', renderExportOptions);
for (const [button, step] of [[el.splitDecrease, -1], [el.splitIncrease, 1]]) {
  button.addEventListener('click', () => {
    if (button.getAttribute('aria-disabled') === 'true') return;
    const parts = normalizeSplitCount(el.splitCount.value, Number(el.splitCount.max));
    el.splitCount.value = String(parts + step);
    renderExportOptions();
  });
}
el.exportForm.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!el.exportDialog.open) return;
  const split = el.split.checked && !el.split.disabled;
  const format = el.exportPdf.checked ? 'pdf' : 'excel';
  if (format === 'excel') {
    exportPreference = {
      split,
      splitCount: split ? normalizeSplitCount(el.splitCount.value, Number(el.splitCount.max)) : exportPreference.splitCount,
    };
    saveSettings();
  }
  syncPartNames();
  const parts = format === 'pdf' ? 1 : selectedExportParts();
  const names = { base: el.exportFileName.value, custom: customPartNames(parts) };
  el.exportDialog.close();
  download(parts, format, names);
});
$('export-options-cancel').addEventListener('click', () => el.exportDialog.close());
el.exportCopyInput.addEventListener('click', async () => {
  const current = readyExport;
  if (!current) return;
  const copied = await copyText(current.sourceText);
  if (current !== readyExport) return;
  el.exportCopyStatus.textContent = copied
    ? 'คัดลอกแล้ว เปิดเว็บในเบราว์เซอร์แล้ววางข้อมูลเพื่อสร้างไฟล์ใหม่'
    : 'คัดลอกไม่ได้ ให้เลือกและคัดลอกข้อความจากช่องวางข้อมูล';
});
el.exportShare.addEventListener('click', async () => {
  const current = readyExport;
  if (!current?.file) return;
  try {
    await navigator.share({ files: [current.file] });
  } catch (error) {
    if (readyExport === current && error?.name !== 'AbortError') {
      el.exportRecovery.open = true;
      el.exportCopyStatus.textContent = 'แชร์ไฟล์ไม่ได้ ลองกดดาวน์โหลดหรือเปิดในเบราว์เซอร์';
    }
  }
});
el.exportAction.addEventListener('click', () => {
  if (state.exportWorker) {
    finishExport('ยกเลิกการสร้างไฟล์แล้ว');
  } else {
    resetExportActions();
    el.exportToast.hidden = true;
    const nextFocus = el.download.hidden ? $('btn-settings') : el.download;
    nextFocus.focus({ preventScroll: true });
  }
});

el.cancel.addEventListener('click', cancelGeneration);
el.generationDialog.addEventListener('cancel', (e) => {
  e.preventDefault();
  cancelGeneration();
});

// ดูรหัสขนาดจริง
el.rows.addEventListener('click', (e) => {
  const mapButton = e.target.closest('[data-map-index]');
  if (mapButton) {
    if (inputTimer !== null) {
      readInput();
      return;
    }
    const index = Number(mapButton.dataset.mapIndex);
    state.mapOverrides.set(index, !isMapEnabled(index));
    applyMapSelection();
    render();
    renderGutter();
    (el.rows.querySelector(`[data-map-index="${index}"]`) ?? el.mapMode).focus({ preventScroll: true });
    return;
  }
  const btn = e.target.closest('.codes');
  if (!btn) return;
  const index = Number(btn.dataset.index);
  const c = state.codes.get(index);
  const r = state.results[index];
  el.viewerTitle.textContent = `แถว ${index + 1}: ${r.coordinates ?? r.value}`;
  el.viewerBody.innerHTML = [
    c.qr ? `<figure><img src="${c.qr.url}" width="${c.qr.w}" height="${c.qr.h}" alt="QR Code ของแถว ${index + 1}" /><figcaption>${r.coordinates ? 'Google Maps' : 'QR Code'}</figcaption></figure>` : '',
    c.barcode ? `<figure>${c.barcode.svg}<figcaption>Barcode (Code 128)</figcaption></figure>` : '',
  ].join('');
  el.viewer.showModal();
  el.viewerBody.scrollTop = 0;
});

$('viewer-close').addEventListener('click', () => el.viewer.close());
el.viewer.addEventListener('click', (e) => {
  if (e.target === el.viewer) el.viewer.close(); // คลิกพื้นหลังเพื่อปิด
});

// ---------- ตั้งค่า (Slide-over Drawer + จำค่าในเครื่อง) ----------
const SETTINGS_KEY = 'qr-barcode-settings-v1';
const DEFAULTS = { type: 'both', size: 'medium', showText: true, mask: false, skip: true, includeExtra: true };
let appliedSettings = DEFAULTS;
let exportPreference = { split: false, splitCount: 2 };

function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...appliedSettings, ...exportPreference }));
  } catch {
    // sandboxed iframe อาจไม่ให้ใช้ localStorage
  }
}

function readSettingsValues() {
  return {
    type: document.querySelector('input[name="type"]:checked').value,
    size: document.querySelector('input[name="size"]:checked').value,
    showText: el.showText.checked,
    mask: el.mask.checked,
    skip: el.skip.checked,
    includeExtra: el.includeExtra.checked,
  };
}

function applySettingsValues(v) {
  const typeEl = document.querySelector(`input[name="type"][value="${v.type}"]`);
  if (typeEl) typeEl.checked = true;
  const sizeEl = document.querySelector(`input[name="size"][value="${v.size}"]`);
  if (sizeEl) sizeEl.checked = true;
  el.showText.checked = Boolean(v.showText);
  el.mask.checked = Boolean(v.mask);
  el.skip.checked = Boolean(v.skip);
  el.includeExtra.checked = Boolean(v.includeExtra);
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    applySettingsValues({ ...DEFAULTS, ...saved });
    exportPreference = { split: Boolean(saved.split), splitCount: normalizeSplitCount(saved.splitCount) };
  } catch {
    // ข้ามถ้าอ่านไม่ได้
  }
}

const settingsBtn = $('btn-settings');
const settingsDrawer = $('settings-drawer');
const settingsBackdrop = $('settings-backdrop');
const app = settingsBtn.closest('.app');

function renderBarcodeSettings() {
  const { type, showText } = readSettingsValues();
  el.showText.disabled = type === 'qr';
  el.mask.disabled = el.showText.disabled || !showText;
  el.wrapShowText.classList.toggle('is-disabled', el.showText.disabled);
  el.wrapMask.classList.toggle('is-disabled', el.mask.disabled);
}

function openSettings() {
  applySettingsValues(appliedSettings);
  renderBarcodeSettings();
  settingsBackdrop.hidden = false;
  settingsDrawer.inert = false;
  settingsDrawer.setAttribute('aria-hidden', 'false');
  settingsBtn.setAttribute('aria-expanded', 'true');
  $('settings-close').focus({ preventScroll: true });
  app.inert = true;
  requestAnimationFrame(() => {
    if (settingsDrawer.inert) return;
    settingsBackdrop.classList.add('is-open');
    settingsDrawer.classList.add('is-open');
  });
}

async function closeSettings() {
  if (settingsDrawer.inert) return;
  settingsBackdrop.classList.remove('is-open');
  settingsDrawer.classList.remove('is-open');
  settingsDrawer.inert = true;
  settingsDrawer.setAttribute('aria-hidden', 'true');
  settingsBtn.setAttribute('aria-expanded', 'false');
  const animations = [...settingsDrawer.getAnimations(), ...settingsBackdrop.getAnimations()];
  await Promise.allSettled(animations.map((animation) => animation.finished));
  settingsBackdrop.hidden = true;
  app.inert = false;
  settingsBtn.focus({ preventScroll: true });
}

async function confirmSettings() {
  if (settingsDrawer.inert || el.settingsSave.disabled) return;
  const next = readSettingsValues();
  const previous = appliedSettings;
  const codesChanged = next.type !== previous.type || next.size !== previous.size || next.skip !== previous.skip ||
    (next.type !== 'qr' && (next.showText !== previous.showText || (next.showText && next.mask !== previous.mask)));
  await closeSettings();
  appliedSettings = next;
  saveSettings();
  if (codesChanged) invalidateCodes();
  if (inputTimer !== null) readInput();
  if (state.results.length && !state.codes) await generate(settingsBtn, { fromSettings: true });
  else render();
}

settingsBtn.addEventListener('click', openSettings);
$('settings-close').addEventListener('click', closeSettings);
el.settingsSave.addEventListener('click', confirmSettings);
settingsBackdrop.addEventListener('click', closeSettings);
document.addEventListener('keydown', (e) => {
  if (settingsDrawer.inert || el.generationDialog.open) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    closeSettings();
  } else if (e.key === 'Tab') {
    const first = $('settings-close');
    const last = el.settingsSave.disabled ? $('btn-reset-settings') : el.settingsSave;
    if (document.activeElement === (e.shiftKey ? first : last)) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
    }
  }
});

$('btn-reset-settings').addEventListener('click', () => {
  applySettingsValues(DEFAULTS);
  renderBarcodeSettings();
});

document.querySelectorAll('input[name="type"], #show-text').forEach((input) =>
  input.addEventListener('change', renderBarcodeSettings),
);

// ---------- Smart Text Editor (ขยายเต็มจอ / ค้นหา-แทนที่ / จัดระเบียบช่องว่าง) ----------
const paneInput = $('pane-input');
const btnExpand = $('btn-expand');
const editorStatus = $('editor-status');
const editorCursor = $('editor-cursor');
const editorStats = $('editor-stats');
const btnFind = $('btn-find');
const findModal = $('find-modal');
const findInput = $('find-input');
const replaceInput = $('replace-input');
const findCount = $('find-count');
const findColOnly = $('find-col-only');
const findColLabel = $('find-col-label');
const findCase = $('find-case');
const findWarning = $('find-warning');
const findPreview = $('find-preview');
const findPreviewList = $('find-preview-list');
const findDone = $('find-done');
const findDoneText = $('find-done-text');
const btnFindNext = $('btn-find-next');
const btnReplaceAll = $('btn-replace-all');
const btnReplaceUndo = $('btn-replace-undo');

function updateEditorCursor() {
  const pos = el.paste.selectionStart || 0;
  const before = el.paste.value.slice(0, pos).split('\n');
  const line = before.length;
  const col = before[before.length - 1].split('\t').length;
  editorCursor.textContent = `บรรทัด ${fmt(line)}, คอลัมน์ ${fmt(col)}`;
}

function updateEditorStatus() {
  const valid = state.results.filter((r) => r.status === STATUS.VALID).length;
  const problem = state.results.length - valid;
  editorStats.textContent = state.results.length
    ? `ทั้งหมด ${fmt(state.results.length)} แถว · พร้อมสร้าง ${fmt(valid)}${problem ? ` · ต้องแก้ไข ${fmt(problem)}` : ''}`
    : 'ยังไม่มีข้อมูล';
}

function setExpanded(expanded) {
  paneInput.classList.toggle('is-expanded', expanded);
  editorStatus.hidden = !expanded;
  btnExpand.setAttribute('aria-pressed', String(expanded));
  btnExpand.setAttribute('aria-label', expanded ? 'ย่อกลับ (Esc)' : 'ขยายเต็มจอ');
  btnExpand.dataset.tooltip = expanded ? 'ย่อกลับ (Esc)' : 'ขยายเต็มจอ';
  btnExpand.innerHTML = `<span class="icon">${expanded ? ICONS.collapse : ICONS.expand}</span>`;
  if (expanded) {
    updateEditorCursor();
    updateEditorStatus();
    el.paste.focus();
  }
}

btnExpand.addEventListener('click', () => setExpanded(!paneInput.classList.contains('is-expanded')));

el.paste.addEventListener('keyup', updateEditorCursor);
el.paste.addEventListener('click', updateEditorCursor);
el.paste.addEventListener('keydown', (e) => {
  // กด Tab ในโหมดเต็มจอ = แทรกตัวคั่นคอลัมน์ (\t)
  if (e.key === 'Tab' && !e.shiftKey && paneInput.classList.contains('is-expanded')) {
    e.preventDefault();
    const s = el.paste.selectionStart;
    const end = el.paste.selectionEnd;
    el.paste.value = `${el.paste.value.slice(0, s)}\t${el.paste.value.slice(end)}`;
    el.paste.selectionStart = el.paste.selectionEnd = s + 1;
    el.paste.dispatchEvent(new Event('input', { bubbles: true }));
    updateEditorCursor();
  }
});

// จัดระเบียบช่องว่างและลบบรรทัดว่าง
$('btn-trim').addEventListener('click', () => {
  const cleaned = el.paste.value
    .split('\n')
    .map((line) => line.split('\t').map((cell) => cell.trim()).join('\t'))
    .filter((line) => line.replace(/\t/g, '') !== '')
    .join('\n');
  if (cleaned !== el.paste.value) {
    el.paste.value = cleaned;
    readInput();
  }
  el.paste.focus();
});

// ค้นหาและแทนที่ (Modal พร้อมตัวอย่างก่อนแก้, ดักข้อผิดพลาด และ Undo)
let replaceUndoText = null;
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function analyzeFind() {
  const q = findInput.value;
  const rep = replaceInput.value.replace(/[\t\r\n]+/g, '');
  const colOnly = findColOnly.checked;
  const caseSensitive = findCase.checked;
  const rawLines = el.paste.value.split('\n');
  const headerIdx = state.hasHeader ? rawLines.findIndex((line) => line.replace(/[\t\r ]/g, '') !== '') : -1;

  if (!q) return { q, rep, totalMatches: 0, affectedRows: [], headerIdx, rawLines };

  const re = new RegExp(escapeRegex(q), caseSensitive ? 'g' : 'gi');
  let totalMatches = 0;
  const affectedRows = [];
  let dataRowNo = 0;

  rawLines.forEach((line, lineIdx) => {
    const isBlank = line.replace(/[\t\r ]/g, '') === '';
    if (isBlank || lineIdx === headerIdx) return;
    dataRowNo++;
    const cells = line.split('\t');
    const targetCols = colOnly ? [state.col] : cells.map((_, c) => c);
    let rowHits = 0;
    let sampleOld = '';
    let sampleNew = '';

    for (const c of targetCols) {
      if (c >= cells.length) continue;
      const cell = cells[c];
      const hits = cell.match(re);
      if (hits) {
        rowHits += hits.length;
        if (!sampleOld) {
          sampleOld = cell;
          sampleNew = cell.replace(re, () => rep);
        }
      }
    }
    if (rowHits > 0) {
      totalMatches += rowHits;
      affectedRows.push({ rowNo: dataRowNo, oldVal: sampleOld, newVal: sampleNew });
    }
  });

  return { q, rep, totalMatches, affectedRows, headerIdx, rawLines, re };
}

function renderFindState() {
  const colTitle = columnName(state.col) || `คอลัมน์ ${colLetter(state.col)}`;
  findColLabel.textContent = `เฉพาะ${colTitle}${state.hasHeader ? ' (ข้ามแถวหัวตาราง)' : ''}`;

  const info = analyzeFind();
  const hasMatch = info.totalMatches > 0;
  btnFindNext.disabled = !hasMatch;
  btnReplaceAll.disabled = !hasMatch;

  findCount.classList.toggle('has-match', hasMatch);
  findCount.classList.toggle('is-none', Boolean(info.q) && !hasMatch);
  findCount.textContent = !info.q
    ? ''
    : hasMatch
      ? `พบ ${fmt(info.totalMatches)} จุด ใน ${fmt(info.affectedRows.length)} แถว`
      : 'ไม่พบข้อความนี้';

  // ดักข้อผิดพลาดสำคัญก่อนแทนที่
  const warnings = [];
  if (hasMatch && replaceInput.value === '') {
    warnings.push(`ช่องแทนที่ว่างอยู่ — การกดแทนที่จะลบ “${info.q}” ออกทั้ง ${fmt(info.totalMatches)} จุด`);
  }
  if (hasMatch && info.rep && settings().type !== 'qr' && /[^\x20-\x7e]/.test(info.rep)) {
    warnings.push('ข้อความแทนที่มีอักษรที่ไม่ใช่ภาษาอังกฤษ/ตัวเลข — แถวที่เปลี่ยนจะสร้าง Barcode ไม่ได้ (สร้างได้เฉพาะ QR)');
  }
  if (/[\t\r\n]/.test(replaceInput.value)) {
    warnings.push('ระบบจะตัดตัวคั่น Tab / ขึ้นบรรทัดใหม่ออกอัตโนมัติเพื่อไม่ให้คอลัมน์เลื่อน');
  }
  findWarning.hidden = warnings.length === 0;
  findWarning.textContent = warnings.join(' · ');

  // ตัวอย่างก่อน-หลัง (สูงสุด 4 แถว)
  findPreview.hidden = !hasMatch;
  if (hasMatch) {
    const shown = info.affectedRows.slice(0, 4);
    const items = shown.map(
      (r) =>
        `<li><span>แถว ${fmt(r.rowNo)}:</span> <span class="find-preview__old">${escapeHtml(r.oldVal)}</span> → <span class="find-preview__new">${escapeHtml(r.newVal || '(ว่าง)')}</span></li>`,
    );
    if (info.affectedRows.length > 4) {
      items.push(`<li>…และอีก ${fmt(info.affectedRows.length - 4)} แถว</li>`);
    }
    findPreviewList.innerHTML = items.join('');
  }
}

function openFind() {
  if (inputLoading || inputFailed) return;
  findDone.hidden = true;
  replaceUndoText = null;
  if (!findModal.open) findModal.showModal();
  btnFind.classList.add('is-active');
  renderFindState();
  findInput.focus();
  findInput.select();
}

function closeFind() {
  if (findModal.open) findModal.close();
  btnFind.classList.remove('is-active');
  el.paste.focus();
}

function findNext() {
  const q = findInput.value;
  if (!q) return;
  const hay = findCase.checked ? el.paste.value : el.paste.value.toLowerCase();
  const needle = findCase.checked ? q : q.toLowerCase();
  const start = el.paste.selectionEnd || 0;
  let idx = hay.indexOf(needle, start);
  if (idx === -1) idx = hay.indexOf(needle, 0);
  if (idx === -1) return;
  closeFind();
  el.paste.focus();
  el.paste.setSelectionRange(idx, idx + q.length);
  updateEditorCursor();
}

btnFind.addEventListener('click', openFind);
$('btn-find-close').addEventListener('click', closeFind);
findModal.addEventListener('click', (e) => {
  if (e.target === findModal) closeFind();
});
findModal.addEventListener('close', () => btnFind.classList.remove('is-active'));

[findInput, replaceInput, findColOnly, findCase].forEach((ctrl) => {
  ctrl.addEventListener('input', () => {
    findDone.hidden = true;
    renderFindState();
  });
  ctrl.addEventListener('change', () => {
    findDone.hidden = true;
    renderFindState();
  });
});

findInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !btnFindNext.disabled) {
    e.preventDefault();
    findNext();
  }
});
btnFindNext.addEventListener('click', findNext);

btnReplaceAll.addEventListener('click', () => {
  const info = analyzeFind();
  if (!info.totalMatches) return;
  replaceUndoText = el.paste.value;
  const colOnly = findColOnly.checked;
  const nextLines = info.rawLines.map((line, lineIdx) => {
    if (lineIdx === info.headerIdx || line.replace(/[\t\r ]/g, '') === '') return line;
    const cells = line.split('\t');
    if (colOnly) {
      if (state.col < cells.length) cells[state.col] = cells[state.col].replace(info.re, () => info.rep);
    } else {
      for (let c = 0; c < cells.length; c++) cells[c] = cells[c].replace(info.re, () => info.rep);
    }
    return cells.join('\t');
  });
  el.paste.value = nextLines.join('\n');
  readInput();
  findDoneText.textContent = `แทนที่แล้ว ${fmt(info.totalMatches)} จุด ใน ${fmt(info.affectedRows.length)} แถว`;
  findDone.hidden = false;
  renderFindState();
});

btnReplaceUndo.addEventListener('click', () => {
  if (replaceUndoText === null) return;
  el.paste.value = replaceUndoText;
  replaceUndoText = null;
  findDone.hidden = true;
  readInput();
  renderFindState();
});

document.addEventListener('keydown', (e) => {
  if (el.generationDialog.open || el.exportDialog.open) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f' && paneInput.contains(document.activeElement)) {
    e.preventDefault();
    openFind();
  } else if (e.key === 'Escape' && !findModal.open && paneInput.classList.contains('is-expanded')) {
    setExpanded(false);
  }
});

// ---------- เริ่มต้น ----------
$('btn-home').addEventListener('click', () => {
  window.location.reload();
});

loadSettings();
appliedSettings = readSettingsValues();
hydrateIcons();
render();
renderGutter();

const reduceScanMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let pasteBoxInView = false;
let scanTimer = null;
let reverseScan = false;

function updateIntroScan() {
  const scanning = el.pasteBox.classList.contains('is-scanning');
  const canScan = pasteBoxInView && !document.hidden && !reduceScanMotion.matches && !app.inert &&
    el.workbench.classList.contains('is-intro') && !el.pasteBox.matches('.has-data, .is-file-drag');
  if (!canScan) {
    clearTimeout(scanTimer);
    scanTimer = null;
    if (scanning) el.pasteBox.classList.remove('is-scanning');
    return;
  }
  if (scanTimer !== null || scanning) return;

  scanTimer = setTimeout(() => {
    scanTimer = null;
    el.pasteBox.classList.toggle('is-scanning-reverse', reverseScan);
    el.pasteBox.classList.add('is-scanning');
    reverseScan = !reverseScan;
  }, 4000 + Math.random() * 6000);
}

el.pasteBox.addEventListener('animationend', (e) => {
  if (e.animationName !== 'intro-scan') return;
  el.pasteBox.classList.remove('is-scanning');
  updateIntroScan();
});

new IntersectionObserver(([entry]) => {
  pasteBoxInView = entry.isIntersecting;
  updateIntroScan();
}).observe(el.pasteBox);

const scanStateObserver = new MutationObserver(updateIntroScan);
scanStateObserver.observe(el.workbench, { attributeFilter: ['class'] });
scanStateObserver.observe(el.pasteBox, { attributeFilter: ['class'] });
scanStateObserver.observe(app, { attributeFilter: ['inert'] });
document.addEventListener('visibilitychange', updateIntroScan);
reduceScanMotion.addEventListener('change', updateIntroScan);

// โฟกัสช่องวางข้อมูลเฉพาะเครื่องที่ใช้เมาส์ (มือถือ/แท็บเล็ตจะไม่เด้งคีย์บอร์ดขึ้นมาเอง)
if (window.matchMedia('(pointer: fine)').matches) el.paste.focus({ preventScroll: true });
