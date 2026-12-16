// Minimal CSV writer (RFC 4180): quotes fields that contain commas, quotes or line breaks.

export type CsvValue = string | number | boolean | null;

export function csvField(value: CsvValue): string {
  if (value === null) return "";
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toCsv(columns: readonly string[], rows: readonly CsvValue[][]): string {
  const lines = [columns.join(","), ...rows.map((row) => row.map(csvField).join(","))];
  return `${lines.join("\n")}\n`;
}
