const FULL_NAME = /^(?:ชื่อนามสกุล|ชื่อสกุล|ชื่อเต็ม|fullname|personname|patientname|employeename)$/u;
const GIVEN_NAME = /^(?:ชื่อ|ชื่อจริง|ชื่อผู้ถือบัตร|ชื่อผู้รับ|ชื่อสมาชิก|ชื่อพนักงาน|ชื่อบุคคล|ชื่อเกษตรกร|name|firstname|givenname|forename)$/u;
const FAMILY_NAME = /^(?:นามสกุล|สกุล|lastname|surname|familyname)$/u;

export function pdfNameColumns(headers) {
  const keys = headers.map((header) => String(header ?? '').normalize('NFKC').toLowerCase()
    .replace(/[^\p{L}\p{M}]/gu, '')
    .replace(/(?:ภาษาไทย|ภาษาอังกฤษ|english|thai)$/u, ''));
  const full = keys.findIndex((key) => FULL_NAME.test(key));
  if (full >= 0) return [full];
  return [keys.findIndex((key) => GIVEN_NAME.test(key)), keys.findIndex((key) => FAMILY_NAME.test(key))]
    .filter((index) => index >= 0);
}

export function pdfDisplayName(values = []) {
  const name = values.join(' ').normalize('NFC')
    .replace(/\p{N}[\p{N}\p{Pd}\s.,/\u200B-\u200D\u2060]*/gu, ' ')
    .replace(/\(\s*\)/g, '')
    .replace(/\s+/gu, ' ')
    .trim();
  return /\p{L}/u.test(name) ? name : '';
}
