import type { Box, Fit } from '../db/types';
import {
  colorIndex,
  FIT_INDEX,
  normalizeTerm,
  OTHER_TYPE_ID,
  typeIndex,
  type Catalogs,
} from './catalog';

/** Columns of the garment CSV, in the template order. */
export const CSV_COLUMNS = [
  'tipo',
  'colore',
  'colore2',
  'vestibilita',
  'marca',
  'taglia',
  'tag',
  'box',
  'quantita',
  'note',
] as const;
export type CsvColumn = (typeof CSV_COLUMNS)[number];

/** Most identical garments one CSV row can create. */
export const MAX_CSV_QUANTITY = 99;

/** Template with the header and two example rows. */
export function csvTemplate(boxes: readonly Pick<Box, 'label'>[] = []): string {
  const box = boxes[0]?.label ?? '';
  return [
    CSV_COLUMNS.join(','),
    `T-shirt,nero,,regular,Nike,M,palestra,${box},5,`,
    `Felpa,grigio chiaro,blu,oversize,,L,"uscita, inverno",${box},1,con cappuccio`,
  ].join('\r\n');
}

/**
 * Splits CSV text into rows of cells (RFC 4180: quotes, doubled quotes, line breaks inside
 * quotes). The separator is a comma, or a semicolon when the first line has more of them
 * (Excel in Italian).
 */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, '');
  const firstLine = src.split(/\r?\n/, 1)[0] ?? '';
  const sep =
    (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') {
        quoted = false;
      } else {
        cell += c;
      }
    } else if (c === '"') {
      quoted = true;
    } else if (c === sep) {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += c;
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

/** A valid row, ready to become `quantity` identical garments. */
export interface CsvGarmentRow {
  /** Line number in the file (the header is line 1). */
  line: number;
  typeId: string;
  colorId: string | null;
  color2Id?: string;
  fit?: Fit;
  brand?: string;
  size?: string;
  tags: string[];
  notes?: string;
  homeBoxId: string | null;
  quantity: number;
}

export interface CsvRowError {
  line: number;
  messages: string[];
}

export interface CsvImport {
  rows: CsvGarmentRow[];
  errors: CsvRowError[];
  /** Problems with the file itself (missing header, unknown columns). */
  fileErrors: string[];
}

const COLUMN_ALIASES: Record<string, CsvColumn> = {
  tipo: 'tipo',
  colore: 'colore',
  'colore 1': 'colore',
  colore2: 'colore2',
  'colore 2': 'colore2',
  'secondo colore': 'colore2',
  vestibilita: 'vestibilita',
  fit: 'vestibilita',
  marca: 'marca',
  brand: 'marca',
  taglia: 'taglia',
  tag: 'tag',
  tags: 'tag',
  box: 'box',
  'box di casa': 'box',
  quantita: 'quantita',
  qta: 'quantita',
  numero: 'quantita',
  note: 'note',
};

/** Finds a box by id, label ("A3·0", "a3-0", "A3 0"), name, or "label name". */
function boxMatcher(boxes: readonly Pick<Box, 'id' | 'label' | 'name'>[]) {
  const key = (s: string) => normalizeTerm(s).replace(/ /g, '');
  return (text: string): { box?: Pick<Box, 'id'>; error?: string } => {
    const k = key(text);
    const byCode = boxes.find((b) => key(b.id) === k || key(b.label) === k);
    if (byCode) return { box: byCode };
    const both = boxes.find((b) => key(`${b.label} ${b.name}`) === k);
    if (both) return { box: both };
    const byName = boxes.filter((b) => key(b.name) === k);
    if (byName.length === 1) return { box: byName[0] };
    if (byName.length > 1) {
      return {
        error: `box «${text}» ambigua: scrivi il codice (${byName.map((b) => b.label).join(', ')})`,
      };
    }
    return { error: `box «${text}» non trovata` };
  };
}

/**
 * Reads and checks a garment CSV. Catalog values are matched ignoring case and accents and
 * accept the catalog synonyms ("nera", "tshirt", "aderente"). Every problem is reported with
 * its line number; nothing is imported while there are errors.
 */
export function readGarmentCsv(
  text: string,
  catalogs: Catalogs,
  boxes: readonly Pick<Box, 'id' | 'label' | 'name'>[],
): CsvImport {
  const all = parseCsv(text);
  const lines = all.map((cells, i) => ({ cells, line: i + 1 }));
  const nonEmpty = lines.filter((l) => l.cells.some((c) => c.trim() !== ''));
  const header = nonEmpty[0];
  if (!header) return { rows: [], errors: [], fileErrors: ['Il file è vuoto.'] };

  const fileErrors: string[] = [];
  const columns = header.cells.map((h) => {
    const name = normalizeTerm(h);
    const col = COLUMN_ALIASES[name] ?? COLUMN_ALIASES[name.replace(/ /g, '')];
    if (!col && name) fileErrors.push(`Colonna sconosciuta «${h.trim()}».`);
    return col;
  });
  if (!columns.includes('tipo')) {
    fileErrors.push(`Manca la colonna «tipo». La prima riga deve essere: ${CSV_COLUMNS.join(',')}`);
  }
  if (fileErrors.length > 0) return { rows: [], errors: [], fileErrors };

  const types = typeIndex(catalogs.types);
  const colors = colorIndex(catalogs.colors);
  const findBox = boxMatcher(boxes);
  const rows: CsvGarmentRow[] = [];
  const errors: CsvRowError[] = [];

  for (const { cells, line } of nonEmpty.slice(1)) {
    const v = {} as Record<CsvColumn, string>;
    for (const c of CSV_COLUMNS) v[c] = '';
    columns.forEach((col, i) => {
      if (col) v[col] = (cells[i] ?? '').trim();
    });
    const messages: string[] = [];

    let typeId: string | undefined;
    if (!v.tipo) messages.push('manca il tipo');
    else {
      const n = normalizeTerm(v.tipo);
      typeId = n === OTHER_TYPE_ID ? OTHER_TYPE_ID : types.get(n);
      if (!typeId) messages.push(`tipo «${v.tipo}» sconosciuto`);
    }
    const color = (text: string, what: string) => {
      if (!text) return undefined;
      const id = colors.get(normalizeTerm(text));
      if (!id) messages.push(`${what} «${text}» sconosciuto`);
      return id;
    };
    const colorId = color(v.colore, 'colore');
    const color2Id = color(v.colore2, 'secondo colore');
    let fit: Fit | undefined;
    if (v.vestibilita) {
      fit = FIT_INDEX.get(normalizeTerm(v.vestibilita));
      if (!fit)
        messages.push(`vestibilità «${v.vestibilita}» sconosciuta: usa oversize, regular o slim`);
    }
    let homeBoxId: string | null = null;
    if (v.box) {
      const found = findBox(v.box);
      if (found.error) messages.push(found.error);
      else homeBoxId = found.box?.id ?? null;
    }
    let quantity = 1;
    if (v.quantita) {
      quantity = Number(v.quantita);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_CSV_QUANTITY) {
        messages.push(
          `quantità «${v.quantita}» non valida: scrivi un numero da 1 a ${MAX_CSV_QUANTITY}`,
        );
      }
    }

    if (messages.length > 0 || !typeId) {
      errors.push({ line, messages });
      continue;
    }
    const tags = [
      ...new Set(
        v.tag
          .split(/[,;|\s]+/)
          .map((t) => t.replace(/^#/, '').toLowerCase())
          .filter(Boolean),
      ),
    ];
    rows.push({
      line,
      typeId,
      colorId: colorId ?? null,
      ...(color2Id ? { color2Id } : {}),
      ...(fit ? { fit } : {}),
      ...(v.marca ? { brand: v.marca } : {}),
      ...(v.taglia ? { size: v.taglia } : {}),
      tags,
      ...(v.note ? { notes: v.note } : {}),
      homeBoxId,
      quantity,
    });
  }
  if (rows.length === 0 && errors.length === 0) fileErrors.push('Il file non contiene capi.');
  return { rows, errors, fileErrors };
}

/** Error text of a row: "Riga 3: colore «verdone» sconosciuto". */
export function rowErrorText(e: CsvRowError): string {
  return `Riga ${e.line}: ${e.messages.join('; ')}`;
}
