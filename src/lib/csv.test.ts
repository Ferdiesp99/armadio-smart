import { describe, expect, it } from 'vitest';
import { DEFAULT_CATALOGS } from './catalog';
import { csvTemplate, parseCsv, readGarmentCsv, rowErrorText } from './csv';

const BOXES = [
  { id: 'CA3M', label: 'A3·0', name: 'Calcio' },
  { id: 'JE5H', label: 'D1·1', name: 'Jeans 1' },
  { id: 'JE6H', label: 'D1·2', name: 'Jeans 2' },
  { id: 'X1', label: 'N1', name: 'Neve' },
  { id: 'X2', label: 'N2', name: 'Neve' },
];
const read = (text: string) => readGarmentCsv(text, DEFAULT_CATALOGS, BOXES);
const HEADER = 'tipo,colore,colore2,vestibilita,marca,taglia,tag,box,quantita,note';

describe('parseCsv', () => {
  it('handles quotes, doubled quotes, line breaks and CRLF', () => {
    expect(parseCsv('a,"b, c","d ""e"""\r\n"x\ny",z\n')).toEqual([
      ['a', 'b, c', 'd "e"'],
      ['x\ny', 'z'],
    ]);
  });
  it('detects the semicolon separator and strips the BOM', () => {
    expect(parseCsv('\uFEFFtipo;colore\nfelpa;nera')).toEqual([
      ['tipo', 'colore'],
      ['felpa', 'nera'],
    ]);
  });
});

describe('readGarmentCsv', () => {
  it('reads the template', () => {
    const r = read(csvTemplate(BOXES));
    expect(r.errors).toEqual([]);
    expect(r.fileErrors).toEqual([]);
    expect(r.rows).toEqual([
      {
        line: 2,
        typeId: 'tshirt',
        colorId: 'nero',
        fit: 'regular',
        brand: 'Nike',
        size: 'M',
        tags: ['palestra'],
        homeBoxId: 'CA3M',
        quantity: 5,
      },
      {
        line: 3,
        typeId: 'felpa',
        colorId: 'grigio-chiaro',
        color2Id: 'blu',
        fit: 'oversize',
        size: 'L',
        tags: ['uscita', 'inverno'],
        notes: 'con cappuccio',
        homeBoxId: 'CA3M',
        quantity: 1,
      },
    ]);
  });

  it('ignores case and accents and accepts synonyms and column aliases', () => {
    const r = read(
      'Tipo;Colore;Vestibilità;Box di casa;Quantità\nT SHIRT;Nera;aderente;d1-1;2\nfelpe;;;jeans 2;\nALTRO;;;;',
    );
    expect(r.errors).toEqual([]);
    expect(r.rows.map((x) => [x.typeId, x.colorId, x.fit, x.homeBoxId, x.quantity])).toEqual([
      ['tshirt', 'nero', 'slim', 'JE5H', 2],
      ['felpa', null, undefined, 'JE6H', 1],
      ['altro', null, undefined, null, 1],
    ]);
  });

  it('reports every problem on its line', () => {
    const r = read(
      [
        HEADER,
        'felpa,verdone,,,,,,,,',
        ',nero,,,,,,,,',
        'felpa,nero,,larghissima,,,,Z9,0,',
        '',
        'felpa,nero,,,,,,Neve,,',
      ].join('\n'),
    );
    expect(r.rows).toEqual([]);
    expect(r.errors.map(rowErrorText)).toEqual([
      'Riga 2: colore «verdone» sconosciuto',
      'Riga 3: manca il tipo',
      'Riga 4: vestibilità «larghissima» sconosciuta: usa oversize, regular o slim; box «Z9» non trovata; quantità «0» non valida: scrivi un numero da 1 a 99',
      'Riga 6: box «Neve» ambigua: scrivi il codice (N1, N2)',
    ]);
  });

  it('reports unknown types and colours', () => {
    expect(read('tipo,colore2\nkimono,viola scuro').errors.map(rowErrorText)).toEqual([
      'Riga 2: tipo «kimono» sconosciuto; secondo colore «viola scuro» sconosciuto',
    ]);
  });

  it('rejects files without the tipo column or with unknown columns', () => {
    expect(read('').fileErrors).toEqual(['Il file è vuoto.']);
    expect(read('colore,prezzo\nnero,10').fileErrors).toEqual([
      'Colonna sconosciuta «prezzo».',
      `Manca la colonna «tipo». La prima riga deve essere: ${HEADER}`,
    ]);
    expect(read('tipo\n\n').fileErrors).toEqual(['Il file non contiene capi.']);
  });

  it('matches boxes by id and by "label name"', () => {
    expect(
      read('tipo,box\nfelpa,ca3m\nfelpa,D1·1 Jeans 1\nfelpa,calcio').rows.map((r) => r.homeBoxId),
    ).toEqual(['CA3M', 'JE5H', 'CA3M']);
  });
});
