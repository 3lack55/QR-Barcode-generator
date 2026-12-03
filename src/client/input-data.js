import { parseTable, guessColumn, hasHeaderRow, inputLineInfo } from './parser.js';
import { mapColumnsFromHeader, mapColumnsFromValues, detectMapRows, validateMappedRows } from './maps.js';

export function inspectInput({ text, fresh, layout, column, hasHeader, manualSource, mapsEnabled, overrides }) {
  const table = parseTable(text);
  const width = table[0]?.length ?? 0;
  const reset = fresh || column >= width;
  if (reset) {
    column = layout?.column ?? guessColumn(table);
    hasHeader = Boolean(mapColumnsFromHeader(table[0])) || (layout?.hasHeader ?? hasHeaderRow(table, column));
  }
  if (reset || manualSource?.column >= width || manualSource?.longitude >= width) manualSource = null;

  const rows = hasHeader ? table.slice(1) : table;
  const header = hasHeader ? mapColumnsFromHeader(table[0]) : null;
  const mapSource = manualSource ?? header ?? mapColumnsFromValues(rows, column);
  const mapRows = detectMapRows(rows, column, mapSource);
  const mapOverrides = new Map();
  if (!reset) {
    for (const [index, enabled, link] of overrides) {
      if (mapRows[index]?.link === link) mapOverrides.set(index, enabled);
    }
  }
  const results = validateMappedRows(rows, column, mapRows, (index) => mapOverrides.get(index) ?? mapsEnabled);
  return { table, col: column, hasHeader, mapSource, manualMapSource: Boolean(manualSource), mapRows, mapOverrides, results, lines: inputLineInfo(text, hasHeader) };
}
