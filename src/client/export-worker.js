import { exportRows, buildWorkbook, workbookBlob, splitRows, zipBlob } from './exporter.js';
import { exportNames } from './filenames.js';
import { buildExportPdf } from './pdf-export.js';

// names = { base: ชื่อหลัก, custom: ชื่อที่ตั้งเองรายไฟล์ } (ว่างได้ จะใช้วันเวลา + เลขลำดับ)
self.onmessage = async ({ data: { exportData, options, parts, format, names = {} } }) => {
  try {
    const rows = exportRows(exportData);
    const when = new Date();
    if (format === 'pdf') {
      const blob = await buildExportPdf(rows, options, (done, total) => self.postMessage({
        type: 'progress', phase: 'pdf', percent: total ? Math.round(done / total * 90) : 90,
      }));
      const [name] = exportNames({ base: names.base, count: 1, ext: 'pdf', when }).files;
      self.postMessage({ type: 'complete', name, blob, count: rows.length, parts: 1 });
      return;
    }

    const groups = splitRows(rows, parts);
    const { files: fileNames, archive } = exportNames({
      base: names.base, custom: names.custom, count: groups.length, ext: 'xlsx', when,
    });
    const files = [];
    for (const [index, group] of groups.entries()) {
      const progress = (phase, percent) => self.postMessage({
        type: 'progress', phase, percent: Math.round(percent), part: index + 1, parts: groups.length,
      });
      const workbook = await buildWorkbook(group, options, (done, total) => {
        progress('build', (index + done / total) * 80 / groups.length);
      });
      progress('compress', groups.length === 1 ? 90 : (index + 1) * 80 / groups.length);
      files.push({ name: fileNames[index], blob: await workbookBlob(workbook) });
    }

    let result = files[0];
    if (files.length > 1) {
      const zipProgress = (percent) => self.postMessage({ type: 'progress', phase: 'zip', percent: 90 + Math.round(percent / 10) });
      zipProgress(0);
      const blob = await zipBlob(files, zipProgress);
      result = { name: archive, blob };
    }
    self.postMessage({ type: 'complete', ...result, count: rows.length, parts: files.length });
  } catch {
    self.postMessage({ type: 'error' });
  }
};
