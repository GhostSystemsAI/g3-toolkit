/**
 * Relational data virtualization (M3.E3.T2).
 *
 * Accepts tabular data (array of objects or CSV string) and merges
 * it as supplementary properties on matching UGM nodes.
 *
 * Framework-agnostic (D6).
 *
 * Roadmap note (2026-06-12): the virtualization requirement was
 * rescoped to visualization-only affordances (source indication and
 * provenance display); this data-join module remains as host-side
 * utility code outside the roadmap.
 */

import type { UGM } from "../ugm";

export interface VirtualizeOptions {
  /** The field in the tabular data that matches UGM node IDs. Default: "id". */
  keyField?: string;
}

/**
 * Merge tabular data as supplementary properties on UGM nodes.
 * A finite numeric key matches the node whose id is its decimal text.
 * @returns the number of nodes that were matched and updated.
 * (Document/unstructured linkage R3.8/R6.3 is NOT implemented here;
 *  this module covers relational virtualization only.)
 */
export function virtualizeRelationalData(
  ugm: UGM,
  data: Record<string, unknown>[],
  options?: VirtualizeOptions,
): number {
  const keyField = options?.keyField ?? "id";
  let matchCount = 0;

  for (const row of data) {
    const key = row[keyField];
    const nodeId = Number.isFinite(key) ? String(key) : key;
    if (typeof nodeId !== "string") continue;
    if (!ugm.hasNode(nodeId)) continue;

    // Merge all columns except the key field as properties
    const properties: Record<string, unknown> = {};
    for (const [column, value] of Object.entries(row)) {
      if (column !== keyField) {
        properties[column] = value;
      }
    }

    ugm.updateNodeProperties(nodeId, properties);
    matchCount++;
  }

  return matchCount;
}

/**
 * Parse a CSV string into an array of row objects.
 * Simple parser; handles quoted fields with commas and doubled quotes.
 * Cells written as plain numbers become numbers; see `parseCell`.
 */
export function parseCSV(csv: string): Record<string, unknown>[] {
  const lines = csv.trim().split("\n");
  if (lines.length < 2) return [];

  const headers = parseCsvLine(lines[0] ?? "");
  const rows: Record<string, unknown>[] = [];

  for (let i = 1; i < lines.length; i++) {
    const values = parseCsvLine(lines[i] ?? "");
    const row: Record<string, unknown> = {};
    for (let j = 0; j < headers.length; j++) {
      const header = headers[j];
      if (header) {
        row[header] = parseCell(values[j] ?? "");
      }
    }
    rows.push(row);
  }

  return rows;
}

/** A fraction ("12.50", ".5") or a signed exponent ("1e-07"). */
const FLOAT_CELL =
  /^-?(?:(?:0|[1-9]\d*)?\.\d+(?:e[+-]?\d+)?|[1-9]\d*e[+-]\d+)$/i;

/**
 * Convert a cell to a number only when it is written as one. An integer must
 * survive the round trip, so identifiers such as "007", "1E5" and integers
 * beyond double precision keep their source text.
 */
function parseCell(text: string): string | number {
  const num = Number(text);
  if (!Number.isFinite(num)) return text;
  return String(num) === text || FLOAT_CELL.test(text) ? num : text;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"' && inQuotes && line[i + 1] === '"') {
      // RFC 4180: a doubled quote inside a quoted field is one literal quote.
      current += '"';
      i++;
    } else if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());

  return result;
}
