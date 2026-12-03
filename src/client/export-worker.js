import { exportRows, buildWorkbook, workbookBlob, exportFileName, pdfFileName, splitRows, partFileName, zipFileName, zipBlob } from './exporter.js';
import { buildExportPdf } from './pdf-export.js';

self.onmessage = async ({ data: { exportData, options, parts, format } }) => {
  try {
    const when = new Date();
    if (format === 'pdf') {
      const rows = exportRows({ ...exportData, includeExtra: true, extraCols: options.nameColumns })
        .map(({ extras, codes }) => ({ names: extras, codes }));
      const blob = await buildExportPdf(rows, options, (done, total) => self.postMessage({
        type: 'progress', phase: 'pdf', percent: total ? Math.round(done / total * 90) : 90,
      }));
      self.postMessage({ type: 'complete', name: pdfFileName(when), blob, count: rows.length, parts: 1 });
      return;
    }

    const rows = exportRows(exportData);
    const groups = splitRows(rows, parts);
    const files = [];
    for (const [index, group] of groups.entries()) {
      const progress = (phase, percent) => self.postMessage({
        type: 'progress', phase, percent: Math.round(percent), part: index + 1, parts: groups.length,
      });
      const workbook = await buildWorkbook(group, options, (done, total) => {
        progress('build', (index + done / total) * 80 / groups.length);
      });
      progress('compress', groups.length === 1 ? 90 : (index + 1) * 80 / groups.length);
      const blob = await workbookBlob(workbook);
      const name = groups.length === 1
        ? exportFileName(when)
        : partFileName(when, index, groups.length, group[0].no, group.at(-1).no);
      files.push({ name, blob });
    }

    let result = files[0];
    if (files.length > 1) {
      const zipProgress = (percent) => self.postMessage({ type: 'progress', phase: 'zip', percent: 90 + Math.round(percent / 10) });
      zipProgress(0);
      const blob = await zipBlob(files, zipProgress);
      result = { name: zipFileName(when), blob };
    }
    self.postMessage({ type: 'complete', ...result, count: rows.length, parts: files.length });
  } catch {
    self.postMessage({ type: 'error' });
  }
};
