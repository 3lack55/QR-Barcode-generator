export function prepareExportDownload(link, blob, name, { userAgent, maxTouchPoints } = navigator) {
  // iPad Safari can advertise a Mac user agent when requesting desktop sites.
  const appleMobile = /iPhone|iPad|iPod/.test(userAgent) ||
    (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  if (!appleMobile) return false;

  // Give iOS a real link tap after the worker finishes, and ask it to save generic bytes.
  const attachment = blob.slice(0, blob.size, 'application/octet-stream');
  link.href = URL.createObjectURL(attachment);
  link.download = name;
  link.hidden = false;
  return true;
}

export function clearExportDownload(link) {
  const url = link.getAttribute('href');
  if (!url) return;
  link.hidden = true;
  link.removeAttribute('href');
  link.removeAttribute('download');
  // The download manager may still be reading the blob when the toast is closed.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
