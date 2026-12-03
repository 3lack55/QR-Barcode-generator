import { describe, expect, it } from 'vitest';
import jsQR from 'jsqr';
import { PRESETS, selectTargets } from '../src/client/codes.js';
import { qrImage } from '../src/client/generator.js';
import { detectMapRows, mapColumnsFromHeader, mapColumnsFromValues, parseCoordinates, validateMappedRows } from '../src/client/maps.js';
import { parseTable } from '../src/client/parser.js';
import { STATUS } from '../src/client/validator.js';

describe('Google Maps coordinates', () => {
  it.each([
    ['13.7563,100.5018'],
    ['13.7563', '100.5018'],
    ['13,7563; 100,5018'],
    ['13,7563 100,5018'],
    ['13.7563/100.5018'],
    ['[13.7563, 100.5018]'],
    ['Longitude: 100.5018 Latitude: 13.7563'],
    ['๑๓.๗๕๖๓ เหนือ ๑๐๐.๕๐๑๘ ตะวันออก'],
    ['100.5018E 13.7563N'],
    ['13.7563N100.5018E'],
    ['13°45.378′ N, 100°30.108′ E'],
    ['13°45′22.68″ N', '100°30′6.48″ E'],
    ['13d45m22.68s N 100d30m6.48s E'],
    ['13 45 22.68 100 30 6.48'],
    ['geo:13.7563,100.5018,30;u=10'],
    ['POINT (100.5018 13.7563)'],
    ['{"type":"Point","coordinates":[100.5018,13.7563]}'],
    ['https://www.google.com/maps/search/?api=1&query=13.7563%2C100.5018'],
    ['https://www.google.co.th/maps/@13.7563,100.5018,16z'],
    ['https://www.google.com/maps/place/Example/@1,2,17z/data=!3d13.7563!4d100.5018'],
  ])('reads %s', (first, second) => {
    const coordinates = parseCoordinates(first, second);
    expect(coordinates?.[0]).toBeCloseTo(13.7563, 10);
    expect(coordinates?.[1]).toBeCloseTo(100.5018, 10);
  });

  it.each([
    ['91,100'], ['13,181'], ['120,45'], ['13°60′,100°30′'],
    ['13°45′60″,100°30′'], ['-13N,100E'], ['+13S,100E'], ['13N,100N'], ['13,100,21'], ['13,75 20'],
    ['13.7563', ''], ['13.7563E', '100.5018N'], ['13.7563'],
    ['https://maps.app.goo.gl/abcd'], ['https://www.google.com/maps/dir/1,2/3,4/@5,6,12z'],
    ['https://example.com/maps/@13.7563,100.5018,16z'], ['https://google.com/maps/search/?api=1&query=Bangkok'],
  ])('rejects invalid, ambiguous, or unavailable coordinates in %s', (first, second) => {
    expect(parseCoordinates(first, second)).toBeNull();
  });

  it('keeps signs and supports numeric boundaries', () => {
    expect(parseCoordinates('13.5 S 100.5 W')).toEqual([-13.5, -100.5]);
    expect(parseCoordinates('0.0, 0.0')).toEqual([0, 0]);
    expect(parseCoordinates('-90.0,180.0')).toEqual([-90, 180]);
  });

  it.each([
    ['062 138'], ['13 100'], ['13, 100'], ['13,100'], ['098 567 7890'], ['13', '100'], ['13.7563', '100'], ['13 100.5'],
  ])('does not treat whole numbers without decimals as coordinates: %s', (first, second) => {
    expect(parseCoordinates(first, second)).toBeNull();
  });

  it('still accepts whole degrees when the text says they are coordinates', () => {
    expect(parseCoordinates('13N 100E')).toEqual([13, 100]);
    expect(parseCoordinates('13°, 100°')).toEqual([13, 100]);
    expect(parseCoordinates('lat 13 long 100')).toEqual([13, 100]);
  });

  it('does not pin rows of phone numbers or short numbers', () => {
    const rows = parseTable(['หมา', '123', '911', '062 138', '098 567 7890'].join('\n'));
    expect(detectMapRows(rows, 0).some(Boolean)).toBe(false);
  });

  it('detects labeled source columns without guessing unnamed columns', () => {
    expect(mapColumnsFromHeader(['ID', 'Longitude (DD)', 'Lat'])).toEqual({ column: 2, longitude: 1 });
    expect(mapColumnsFromHeader(['ชื่อ', 'GPS Coordinates'])).toEqual({ column: 1, longitude: null });
    expect(mapColumnsFromHeader(['ชื่อ', 'พิกัด'])).toEqual({ column: 1, longitude: null });
    expect(mapColumnsFromHeader(['13', '100'])).toBeNull();
  });

  it('detects eight headerless Lat/Long rows pasted from a spreadsheet', () => {
    const input = [
      '14.5814551\t102.1187995',
      '14.5016637\t102.0576935',
      '14.5446230\t102.1209778',
      '14.5482618\t102.1294605',
      '14.5470238\t102.1208985',
      '14.5084817\t102.0748058',
      '14.5075458\t102.0734900',
      '14.5082917\t102.0751000',
    ].join('\n');
    const rows = parseTable(input);
    const detected = mapColumnsFromValues(rows, 0);
    expect(detected).toEqual({ column: 0, longitude: 1 });
    const results = validateMappedRows(rows, 0, detectMapRows(rows, 0, detected), () => true);
    expect(results.map((row) => row.status)).toEqual(Array(8).fill(STATUS.VALID));
    expect(results[0].value).toBe('https://www.google.com/maps/search/?api=1&query=14.5814551%2C102.1187995');
  });

  it('detects sparse split coordinates after ordinary rows in a two-column paste', () => {
    const rows = Array.from({ length: 30 }, (_, i) => [`SKU-${i + 1}`, '']);
    rows.push(['14.5814551', '102.1187995']);
    const source = mapColumnsFromValues(rows, 0);
    expect(source).toEqual({ column: 0, longitude: 1 });
    const detected = detectMapRows(rows, 0, source);
    expect(detected.filter(Boolean)).toHaveLength(1);
    expect(detected.at(-1)?.coordinates).toBe('14.5814551,102.1187995');
  });

  it.each([
    [[['102.12', '14.58'], ['102.13', '14.59']], 1, 0],
    [[['40.125W', '13.5N', 'warehouse'], ['41W', '14N', 'store']], 1, 0],
    [[['13,75', '100,50'], ['14,20', '101,40']], 0, 1],
    [[['13 45.378', '100 30.108']], 0, 1],
    [[['13.5', '42.1'], ['13.6', '42.2']], 0, 1],
    [[['label', '13.5,100.5'], ['label', '14.5,101.5']], 1, null],
    [[['13.5', '100.5'], ['91', '100.6']], 0, 1],
  ])('detects the usable coordinate columns in %j', (rows, column, longitude) => {
    expect(mapColumnsFromValues(rows, 0)).toEqual({ column, longitude });
  });

  it('does not pick among competing numeric columns or rows with conflicting order', () => {
    expect(mapColumnsFromValues([['4.5', '14.58', '102.12'], ['5.5', '14.59', '102.13']], 0)).toBeNull();
    expect(mapColumnsFromValues([['14.58', '102.12'], ['102.13', '14.59']], 0)).toBeNull();
  });

  it('ignores a whole-number ID column next to Lat/Long columns', () => {
    expect(mapColumnsFromValues([['4', '14.58', '102.12'], ['5', '14.59', '102.13']], 0)).toEqual({ column: 1, longitude: 2 });
  });

  it('deduplicates locations, preserves ordinary rows, and encodes the Maps URL', () => {
    const input = [
      ['13.5,100.5'], ['13°30\'N,100°30\'E'], ['13.5'], [''], ['1e-7,100.5'],
    ];
    const rows = validateMappedRows(input, 0, detectMapRows(input, 0, null), () => true);
    expect(rows.map((row) => row.status)).toEqual([
      STATUS.VALID, STATUS.DUPLICATE, STATUS.VALID, STATUS.EMPTY, STATUS.VALID,
    ]);
    expect(rows[2]).toMatchObject({ raw: '13.5', value: '13.5' });
    expect(selectTargets(rows, { type: 'qr', skipProblems: false }).map(({ index }) => index)).toEqual([0, 1, 2, 4]);
    const targets = selectTargets(rows, { type: 'qr', skipProblems: true });
    expect(targets.map(({ index }) => index)).toEqual([0, 2, 4]);
    const image = qrImage(targets.at(-1).value, PRESETS.medium);
    const decoded = jsQR(image.data, image.width, image.width)?.data;
    expect(decoded).toBe('https://www.google.com/maps/search/?api=1&query=0.0000001%2C100.5');
  });

  it('uses map QR only for the enabled rows and keeps the ordinary barcode targets', () => {
    const input = [['SKU-1'], ['13.5,100.5'], ['14.5,101.5']];
    const detected = detectMapRows(input, 0, null);
    expect(detected.map((row) => row?.coordinates)).toEqual([undefined, '13.5,100.5', '14.5,101.5']);
    const rows = validateMappedRows(input, 0, detected, (index) => index !== 1);
    const targets = selectTargets(rows, { type: 'barcode', skipProblems: true });
    expect(targets).toEqual([
      { index: 0, value: 'SKU-1', barcodeOk: true },
      { index: 1, value: '13.5,100.5', barcodeOk: true },
      { index: 2, value: 'https://www.google.com/maps/search/?api=1&query=14.5%2C101.5', barcodeOk: false, type: 'qr' },
    ]);
  });

  it('accepts complete pairs in column A while handling separate Lat/Long columns', () => {
    const input = [['14,58', ''], ['SKU-1', ''], ['13.5', '100.5'], ['14.6, 101.5', ''], ['91', '102']];
    const detected = detectMapRows(input, 0, { column: 0, longitude: 1 });
    expect(detected.map((row) => row?.coordinates)).toEqual([undefined, undefined, '13.5,100.5', '14.6,101.5', undefined]);
    const rows = validateMappedRows(input, 0, detected, () => true);
    expect(rows.map((row) => row.status)).toEqual([
      STATUS.INVALID_COORDINATES, STATUS.VALID, STATUS.VALID, STATUS.VALID, STATUS.INVALID_COORDINATES,
    ]);
  });

  it('keeps both coordinates as plain text when turning links off', () => {
    const input = [['WH-01', '14.58', '102.11'], ['WH-02', 'geo:13.5,100.5', ''], ['WH-03', '', '']];
    const detected = detectMapRows(input, 0, { column: 1, longitude: 2 });
    const rows = validateMappedRows(input, 0, detected, () => false);
    expect(rows.map(({ value }) => value)).toEqual(['14.58,102.11', '13.5,100.5', 'WH-03']);
    expect(rows.map(({ coordinateText }) => coordinateText)).toEqual([true, true, undefined]);
  });
});
