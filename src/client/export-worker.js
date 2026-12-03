import { exportRows, buildWorkbook, workbookBlob, exportFileName } from './exporter.js';

self.onmessage = async ({ data: { exportData, options } }) => {
  try {
    const rows = exportRows(exportData);
    const workbook = await buildWorkbook(rows, options, (done, total) => {
      self.postMessage({ type: 'progress', percent: Math.round((done / total) * 80) });
    });
    self.postMessage({ type: 'progress', percent: 90 });
    const blob = await workbookBlob(workbook);
    self.postMessage({ type: 'complete', blob, name: exportFileName(), count: rows.length });
  } catch {
    self.postMessage({ type: 'error' });
  }
};
