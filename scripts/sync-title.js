// ให้ชื่อแท็บของ Web App (Code.js → .setTitle) ตรงกับ <title> ใน index.html
// Apps Script แสดงหน้าเว็บใน iframe ชื่อแท็บจึงมาจาก setTitle ฝั่ง server เท่านั้น

const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };

export function pageTitle(html) {
  const m = html.match(/<title>([\s\S]*?)<\/title>/i);
  if (!m) throw new Error('ไม่พบ <title> ใน index.html');
  return m[1].trim().replace(/&(amp|lt|gt|quot|#39);/g, (e) => ENTITIES[e]);
}

export function syncTitle(codeJs, title) {
  const re = /\.setTitle\((['"])(?:\\.|(?!\1).)*\1\)/;
  if (!re.test(codeJs)) throw new Error('ไม่พบ .setTitle(...) ใน Code.js');
  const literal = title.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  return codeJs.replace(re, () => `.setTitle('${literal}')`);
}
