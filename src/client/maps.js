import { normalizeValue, validateValues, STATUS } from './validator.js';

const LATITUDE = /^(?:lat(?:itude)?|ละติจูด|ละติจูท)$/i;
const LONGITUDE = /^(?:lon(?:g(?:itude)?)?|lng|ลองจิจูด|ลองจิจูท)$/i;
const PAIR_HEADER = /^(?:lat(?:itude)?(?:long(?:itude)?|lon|lng)|(?:gps)?coordinates?|gps|พิกัด|พิกัดgps)$/i;
const LABEL = /^(lat(?:itude)?|lon(?:g(?:itude)?)?|lng|ละติจู[ดท]|ลองจิจู[ดท])(?=\s|:|=|[+−\-\d])\s*[:=]?\s*/i;
const PREFIX_DIRECTION = /^([NSEW])\s*(?=[+.\-,\d])/i;
const SUFFIX_DIRECTION = /([NSEW])$/i;
const DECIMAL = /^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)(?:e[+-]?\d+)?\s*°?$/i;
const DEGREES = /^(?<degrees>[+-]?\d+)(?:\s*[°d]\s*|\s+)(?<minutes>\d+(?:[.,]\d+)?)(?:(?:\s*['m]\s*|\s+)(?<seconds>\d+(?:[.,]\d+)?)\s*"?|\s*['m])?$/i;
const DIRECTIONS = { N: [0, 1], S: [0, -1], E: [1, 1], W: [1, -1] };
const formatDegrees = new Intl.NumberFormat('en-US', { useGrouping: false, maximumFractionDigits: 16 });

function cleanCoordinate(value) {
  return normalizeValue(value)
    .replace(/[″”ʺ]/g, '"')
    .replace(/[′’ʹ]/g, "'")
    .normalize('NFKC')
    .replace(/[๐-๙]/g, (c) => String(c.charCodeAt(0) - 0x0e50))
    .replace(/−/g, '-')
    .replace(/\bdegrees?\b/gi, '°')
    .replace(/\bminutes?\b/gi, "'")
    .replace(/\bseconds?\b/gi, '"')
    .replace(/(\d\s*m\s*\d+(?:[.,]\d+)?)\s*s(?=\s*[NSEW]|\s*(?:[,;|/]|$))/gi, '$1"')
    .replace(/ตะวันออก|ตะวันตก|เหนือ|ใต้/g, (word) => ({ เหนือ: 'N', ใต้: 'S', ตะวันออก: 'E', ตะวันตก: 'W' })[word])
    .replace(/\b(north|south|east|west)\b/gi, (word) => word[0].toUpperCase())
    .trim();
}

function number(text) {
  return Number(text.replace(',', '.'));
}

function parseAngle(input) {
  let text = input.trim();
  if (!text || text.length > 80) return null;
  const label = text.match(LABEL);
  const axis = label ? (LATITUDE.test(label[1]) ? 0 : 1) : null;
  if (label) text = text.slice(label[0].length);

  const prefix = text.match(PREFIX_DIRECTION);
  const suffix = text.match(SUFFIX_DIRECTION);
  if (prefix && suffix) return null;
  const direction = DIRECTIONS[(prefix ?? suffix)?.[1].toUpperCase()];
  if (direction && axis !== null && axis !== direction[0]) return null;
  if (prefix) text = text.slice(prefix[0].length).trim();
  if (suffix) text = text.slice(0, -1).trim();
  // ตัวเลขล้วนที่ไม่มีทศนิยม (เช่น 062 138, เบอร์โทร) ไม่นับเป็นพิกัด
  // ยกเว้นมีสิ่งที่บอกชัดว่าเป็นพิกัด: ป้าย lat/long, ทิศ N/S/E/W หรือสัญลักษณ์องศา ลิปดา
  if (!label && !direction && !/[°'"dm]/i.test(text) && !/[.,]\d|\de[+-]?\d/i.test(text)) return null;

  let value;
  if (DECIMAL.test(text)) {
    value = number(text.replace(/°$/, '').trim());
  } else {
    const dms = text.match(DEGREES)?.groups;
    if (!dms) return null;
    const minutes = number(dms.minutes);
    const seconds = dms.seconds ? number(dms.seconds) : 0;
    if (minutes >= 60 || seconds >= 60 || (dms.seconds && !Number.isInteger(minutes))) return null;
    value = Math.abs(Number(dms.degrees)) + minutes / 60 + seconds / 3600;
    if (text.startsWith('-')) value = -value;
  }
  if (!Number.isFinite(value) || Math.abs(value) > 180) return null;
  if (direction) {
    if ((value < 0 && direction[1] > 0) || (text.startsWith('+') && direction[1] < 0)) return null;
    value = Math.abs(value) * direction[1];
  }
  return { value, axis: direction?.[0] ?? axis };
}

function point(latitude, longitude) {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return [latitude || 0, longitude || 0];
}

function orderedPair(first, second, allowReverse = false) {
  if (!first || !second) return null;
  if (allowReverse && (first.axis === 1 || second.axis === 0)) return orderedPair(second, first);
  if (first.axis === 1 || second.axis === 0) return null;
  return point(first.value, second.value);
}

function parsePair(text) {
  if (text.length > 160) return null;
  const parts = text.split(/\s*(?:[;|/]|\r?\n)\s*/);
  if (parts.length > 1) {
    return parts.length === 2 ? orderedPair(parseAngle(parts[0]), parseAngle(parts[1]), true) : null;
  }

  // A comma with adjacent whitespace is a pair separator, never a decimal mark.
  const comma = text.split(/\s*,\s*/);
  if (comma.length === 2 && /\s,|,\s/.test(text)) {
    const match = orderedPair(parseAngle(comma[0]), parseAngle(comma[1]), true);
    if (match) return match;
  }

  // Try token boundaries, while leaving numeric groups inside each angle intact.
  const boundaries = /[\s,]+|(?<=[\d'"°])(?=[NSEW]\s*[+\-\d])|(?<=[NSEW])(?=[+\-\d])/gi;
  const matches = new Map();
  for (const separator of text.matchAll(boundaries)) {
    const left = text.slice(0, separator.index);
    const right = text.slice(separator.index + separator[0].length);
    const match = orderedPair(parseAngle(left), parseAngle(right), true);
    if (match) matches.set(match.join(','), match);
    if (matches.size > 1) return null;
  }
  return matches.values().next().value ?? null;
}

function parseMapsUrl(text) {
  let url;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  const google = /^(?:(?:www|maps)\.)?google\.(?:com|[a-z]{2}|(?:com|co)\.[a-z]{2})$/i;
  if (!google.test(url.hostname) || (url.hostname.split('.')[0] !== 'maps' && !/^\/maps(?:\/|$)/.test(url.pathname))) return null;
  if (/^\/maps\/dir(?:\/|$)/.test(url.pathname)) return null;
  const query = url.searchParams.get('query') ?? url.searchParams.get('q') ?? url.searchParams.get('ll');
  if (query) {
    const match = parsePair(cleanCoordinate(query));
    if (match) return match;
  }
  const place = url.pathname.match(/!3d([+-]?\d+(?:\.\d+)?)!4d([+-]?\d+(?:\.\d+)?)/);
  const center = url.pathname.match(/\/@([+-]?\d+(?:\.\d+)?),([+-]?\d+(?:\.\d+)?)(?:,|$)/);
  const match = place ?? center;
  return match ? point(Number(match[1]), Number(match[2])) : null;
}

/** [latitude, longitude] or null when the input is invalid or ambiguous. */
export function parseCoordinates(first, second) {
  const text = cleanCoordinate(first);
  if (second !== undefined) return orderedPair(parseAngle(text), parseAngle(cleanCoordinate(second)));
  if (text.length > 2048) return null;
  if (/^https?:\/\//i.test(text)) return parseMapsUrl(text);
  if (text.length > 160) return null;

  const wkt = text.match(/^POINT\s*\(\s*([+-]?\d+(?:\.\d+)?)\s+([+-]?\d+(?:\.\d+)?)\s*\)$/i);
  if (wkt) return point(Number(wkt[2]), Number(wkt[1]));
  const geo = text.match(/^geo:([+-]?\d+(?:\.\d+)?),([+-]?\d+(?:\.\d+)?)(?:,[+-]?\d+(?:\.\d+)?)?(?:;[^\s]*)?$/i);
  if (geo) return point(Number(geo[1]), Number(geo[2]));
  if (text.startsWith('{')) {
    try {
      const geoJson = JSON.parse(text);
      if (geoJson.type === 'Point' && Array.isArray(geoJson.coordinates)) {
        return point(geoJson.coordinates[1], geoJson.coordinates[0]);
      }
    } catch {
      // An invalid JSON coordinate is reported as an invalid row.
    }
    return null;
  }
  return parsePair(text.replace(/^\((.*)\)$|^\[(.*)\]$/s, '$1$2').trim());
}

export function mapColumnsFromHeader(header = []) {
  const names = header.map((cell) => normalizeValue(cell).replace(/[\s_()/,-]/g, '').replace(/(?:decimaldegrees|degrees|deg|dd)$/i, ''));
  const latitude = names.findIndex((name) => LATITUDE.test(name));
  const longitude = names.findIndex((name) => LONGITUDE.test(name));
  if (latitude >= 0 && longitude >= 0) return { column: latitude, longitude };
  const column = names.findIndex((name) => PAIR_HEADER.test(name));
  return column >= 0 ? { column, longitude: null } : null;
}

function inspectMapColumn(sample, column) {
  const values = sample.map((row) => cleanCoordinate(row[column]));
  const angles = values.map(parseAngle);
  const populated = values.filter(Boolean);
  const minimum = Math.ceil(populated.length / 2);
  return {
    column,
    angles,
    single: minimum > 0 && angles.filter(Boolean).length >= minimum,
    pairs: minimum > 0 && populated.filter((value) => parseCoordinates(value)).length >= minimum,
    compoundAngles: populated.every((value) => DEGREES.test(value) || (DECIMAL.test(value) && value.includes(','))),
  };
}

function inferMapColumns(sample, preferredColumn) {
  const columns = (sample[0] ?? []).map((_, column) => inspectMapColumn(sample, column));
  const combined = columns.filter((column) => column.pairs);
  const separate = columns.filter((column) => column.single);

  // Decimal commas or unmarked minutes can look like a pair in a single cell.
  if (separate.length === 2 && (!combined.length || separate.every((column) => column.compoundAngles))) {
    const [left, right] = separate;
    let forward = false;
    let requiresForward = false;
    let requiresReverse = false;
    for (const [index, first] of left.angles.entries()) {
      const second = right.angles[index];
      const leftFirst = Boolean(orderedPair(first, second));
      const rightFirst = Boolean(orderedPair(second, first));
      forward ||= leftFirst;
      requiresForward ||= leftFirst && !rightFirst;
      requiresReverse ||= rightFirst && !leftFirst;
    }
    if (requiresForward && requiresReverse) return null;
    if (requiresReverse) return { column: right.column, longitude: left.column };
    if (forward) return { column: left.column, longitude: right.column };
  }

  const selected = combined.find(({ column }) => column === preferredColumn) ?? (combined.length === 1 ? combined[0] : null);
  return selected ? { column: selected.column, longitude: null } : null;
}

/** Detect a coordinate source from unlabeled rows without choosing between competing columns. */
export function mapColumnsFromValues(rows, preferredColumn) {
  const sample = rows.slice(0, 24);
  const source = inferMapColumns(sample, preferredColumn);
  if (source || sample[0]?.length !== 2) return source;

  // Ordinary rows can appear before the first coordinate pair in a two-column paste.
  const pairedRows = rows.filter(([first, second]) => first && second).slice(0, 24);
  return pairedRows.length ? inferMapColumns(pairedRows, preferredColumn) : null;
}

export function detectMapRows(rows, valueColumn, source) {
  const column = source?.column ?? valueColumn;
  const longitude = source?.longitude ?? null;
  return rows.map((row) => {
    const first = row[column] ?? '';
    const second = longitude === null ? '' : (row[longitude] ?? '');
    const raw = [first, second].filter(Boolean).join(', ');
    const firstAngle = longitude !== null && !second ? parseAngle(cleanCoordinate(first)) : null;
    const pair = firstAngle ? null : parseCoordinates(first, second || undefined);
    // A row may have a complete pair in its primary cell even when other rows use separate columns.
    const fallback = pair || column === valueColumn || longitude === valueColumn ? null : parseCoordinates(row[valueColumn]);
    const coordinates = (pair ?? fallback)?.map((angle) => formatDegrees.format(angle)).join(',');
    if (coordinates) {
      return {
        raw: fallback ? row[valueColumn] : raw,
        coordinates,
        link: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(coordinates)}`,
      };
    }
    return longitude !== null && (second || firstAngle) ? { raw } : null;
  });
}

export function validateMappedRows(rows, valueColumn, detected, isEnabled) {
  const sources = rows.map((row, i) => {
    const map = detected[i];
    if (map && isEnabled(i)) return map.link ?? '';
    return map?.coordinates ?? row[valueColumn];
  });
  return validateValues(sources).map((result, i) => {
    const map = detected[i];
    if (!map) return result;
    if (!isEnabled(i)) return map.link ? { ...result, raw: map.raw, coordinateText: true } : result;
    if (!map.link) return { ...result, raw: map.raw, status: STATUS.INVALID_COORDINATES };
    return { ...result, raw: map.raw, coordinates: map.coordinates };
  });
}
