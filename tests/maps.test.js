import { describe, expect, it } from 'vitest';
import jsQR from 'jsqr';
import { PRESETS, selectTargets } from '../src/client/codes.js';
import { qrImage } from '../src/client/generator.js';
import { mapColumnsFromHeader, parseCoordinates, validateMapRows } from '../src/client/maps.js';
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
    expect(parseCoordinates('0,0')).toEqual([0, 0]);
    expect(parseCoordinates('-90,180')).toEqual([-90, 180]);
  });

  it('detects labeled source columns without guessing unnamed columns', () => {
    expect(mapColumnsFromHeader(['ID', 'Longitude (DD)', 'Lat'])).toEqual({ column: 2, longitude: 1 });
    expect(mapColumnsFromHeader(['ชื่อ', 'GPS Coordinates'])).toEqual({ column: 1, longitude: null });
    expect(mapColumnsFromHeader(['ชื่อ', 'พิกัด'])).toEqual({ column: 1, longitude: null });
    expect(mapColumnsFromHeader(['13', '100'])).toBeNull();
  });

  it('deduplicates locations, skips bad rows regardless of the skip toggle, and encodes the Maps URL', () => {
    const rows = validateMapRows([
      ['13.5,100.5'], ['13°30\'N,100°30\'E'], ['13.5'], [''], ['1e-7,100.5'],
    ], 0, null);
    expect(rows.map((row) => row.status)).toEqual([
      STATUS.VALID, STATUS.DUPLICATE, STATUS.INVALID_COORDINATES, STATUS.EMPTY, STATUS.VALID,
    ]);
    expect(rows[2]).toMatchObject({ raw: '13.5', value: '' });
    expect(selectTargets(rows, { type: 'qr', skipProblems: false }).map(({ index }) => index)).toEqual([0, 1, 4]);
    const targets = selectTargets(rows, { type: 'qr', skipProblems: true });
    expect(targets.map(({ index }) => index)).toEqual([0, 4]);
    const image = qrImage(targets[1].value, PRESETS.medium);
    const decoded = jsQR(image.data, image.width, image.width)?.data;
    expect(decoded).toBe('https://www.google.com/maps/search/?api=1&query=0.0000001%2C100.5');
  });
});
