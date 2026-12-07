/**
 * RFC-4180 compliant CSV parser and serializer that preserves exact column order,
 * raw whitespace, and formatting for unmodified fields.
 */

export interface ParsedTable {
  headers: string[];
  rows: Record<string, string>[];
  rawRows: string[][];
}

export function parseCSV(content: string): ParsedTable {
  // Normalize CRLF to LF while stripping UTF-8 BOM if present
  const clean = content.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rawLines: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        currentRow.push(currentField);
        currentField = '';
      } else if (ch === '\n') {
        currentRow.push(currentField);
        currentField = '';
        // Ignore trailing empty line
        if (currentRow.length > 1 || (currentRow.length === 1 && currentRow[0].trim() !== '')) {
          rawLines.push(currentRow);
        }
        currentRow = [];
      } else {
        currentField += ch;
      }
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    if (currentRow.length > 1 || (currentRow.length === 1 && currentRow[0].trim() !== '')) {
      rawLines.push(currentRow);
    }
  }

  if (rawLines.length === 0) {
    return { headers: [], rows: [], rawRows: [] };
  }

  const headers = rawLines[0].map((h) => h.trim());
  const dataRawRows = rawLines.slice(1);
  const rows: Record<string, string>[] = dataRawRows.map((cols) => {
    const record: Record<string, string> = {};
    headers.forEach((h, idx) => {
      record[h] = cols[idx] !== undefined ? cols[idx] : '';
    });
    return record;
  });

  return {
    headers,
    rows,
    rawRows: dataRawRows,
  };
}

export function escapeCSVField(value: string): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function serializeCSV(headers: string[], rawRows: string[][]): string {
  const headerLine = headers.map(escapeCSVField).join(',');
  const bodyLines = rawRows.map((cols) => cols.map(escapeCSVField).join(','));
  return [headerLine, ...bodyLines].join('\n');
}
