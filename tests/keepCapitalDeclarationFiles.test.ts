import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  filesFilteredDetail,
  keepCapitalDeclarationFiles,
  type KeepTextReader,
} from '../src/agents/declarationOfCapital/documentFetch/keepCapitalDeclarationFiles.js';
import { listProviderSpecs } from '../src/agents/declarationOfCapital/documentFetch/providers.js';
import { noteSiteLists, siteListsDetail, siteListsOf, type FetchedDocument } from '../src/agents/declarationOfCapital/documentFetch/types.js';

// The filter of a site that keeps only capital declaration files (openspec
// `document-fetch`, "A site that keeps only capital declaration files drops
// every other downloaded file"): a downloaded file goes on through the
// delivery only when its text holds the words "אישור מס להצהרת הון". No model
// is called. The first cases read synthetic PDF files (evals/make-files.ts)
// with the real reader; the cases per site use hand-written text.
const FILES = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'evals', 'files');
const pdfFile = (name: string, title: string, place: string | null = null): FetchedDocument => ({
  buffer: readFileSync(path.join(FILES, name)),
  filename: name,
  contentType: 'application/pdf',
  title,
  kind: 'pension_annual',
  siteGroup: place,
});

describe('keepCapitalDeclarationFiles — synthetic PDF files, the real reader', () => {
  it('one kept and one dropped: a short report with the words, and a report without them', async () => {
    const withWords = pdfFile('harel_pension_short_report_2025.pdf', 'דוח שנתי מקוצר ואישורי מס', 'פנסיה');
    const without = pdfFile('harel_risk_policy_2025.pdf', 'פירוט הפקדות', 'פנסיה');
    const { kept, decisions } = await keepCapitalDeclarationFiles([withWords, without]);
    assert.deepEqual(kept, [withWords]);
    assert.deepEqual(decisions, [
      { name: 'דוח שנתי מקוצר ואישורי מס', place: 'פנסיה', kept: true, reason: 'words_found' },
      { name: 'פירוט הפקדות', place: 'פנסיה', kept: false, reason: 'words_not_found' },
    ]);
  });

  it('a file with no text is dropped with the reason "no text"', async () => {
    // A valid PDF of one empty page: a scan gives the same, no text at all.
    const blank: FetchedDocument = {
      buffer: Buffer.from(
        '%PDF-1.4\n1 0 obj\n<</Type/Catalog/Pages 2 0 R>>\nendobj\n2 0 obj\n<</Type/Pages/Kids[3 0 R]/Count 1>>\nendobj\n3 0 obj\n<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>\nendobj\ntrailer\n<</Root 1 0 R/Size 4>>\n%%EOF',
        'latin1',
      ),
      filename: 'scan.pdf',
      contentType: 'application/pdf',
      kind: 'pension_annual',
    };
    const { kept, decisions } = await keepCapitalDeclarationFiles([blank]);
    assert.deepEqual(kept, []);
    assert.deepEqual(decisions, [{ name: 'scan.pdf', place: null, kept: false, reason: 'no_text' }]);
  });

  it('a file that is not a PDF is dropped with the reason "no text", and nothing throws', async () => {
    const html: FetchedDocument = { buffer: Buffer.from('<html>אישור מס להצהרת הון</html>'), filename: 'page.html', contentType: 'text/html', kind: 'other' };
    const broken: FetchedDocument = { buffer: Buffer.from('%PDF-1.4 not really a pdf'), filename: 'broken.pdf', contentType: 'application/pdf', kind: 'other' };
    const { kept, decisions } = await keepCapitalDeclarationFiles([html, broken]);
    assert.deepEqual(kept, []);
    assert.deepEqual(decisions.map((d) => d.reason), ['no_text', 'no_text']);
  });

  it('every file dropped: nothing is kept', async () => {
    const { kept, decisions } = await keepCapitalDeclarationFiles([
      pdfFile('harel_risk_policy_2025.pdf', 'אישור מס על תשלום פרמיה'),
      pdfFile('menora_pension_2025.pdf', 'דוח שנתי מקוצר'),
    ]);
    assert.deepEqual(kept, []);
    assert.deepEqual(decisions.map((d) => [d.kept, d.reason]), [
      [false, 'words_not_found'],
      [false, 'words_not_found'],
    ]);
  });

  it('two files with the same bytes: one is kept, the other is a copy', async () => {
    const first = pdfFile('harel_pension_short_report_2025.pdf', 'דוח שנתי מקוצר ואישורי מס');
    const second = { ...pdfFile('harel_pension_short_report_2025.pdf', 'דוח שנתי מקוצר ואישורי מס'), filename: 'again.pdf' };
    const { kept, decisions } = await keepCapitalDeclarationFiles([first, second]);
    assert.deepEqual(kept, [first]);
    assert.deepEqual(decisions.map((d) => [d.kept, d.reason]), [
      [true, 'words_found'],
      [false, 'copy'],
    ]);
  });

  it('two different files that both hold the words are both kept', async () => {
    const pension = pdfFile('harel_pension_short_report_2025.pdf', 'דוח שנתי מקוצר ואישורי מס');
    const managers = pdfFile('harel_managers_insurance_2025.pdf', 'דוח שנתי מקוצר ואישורי מס');
    const { kept } = await keepCapitalDeclarationFiles([pension, managers]);
    assert.deepEqual(kept, [pension, managers]);
  });
});

// One case per scenario of the keep requirement of each site, with the text
// each file would give. The reader is a parameter, so no PDF is needed.
const CERTIFICATE = 'אישור מס להצהרת הון:';
/** A downloaded file whose text is `text`; the bytes differ per file name. */
const textFile = (filename: string, text: string | Error, place: string, title = filename): FetchedDocument & { text: string | Error } => ({
  buffer: Buffer.from(`%PDF- ${filename}`),
  filename,
  contentType: 'application/pdf',
  title,
  kind: 'other',
  siteGroup: place,
  text,
});
const readGiven: KeepTextReader = async (doc) => {
  const text = (doc as FetchedDocument & { text: string | Error }).text;
  if (text instanceof Error) throw text;
  return text;
};
const keptNames = async (docs: FetchedDocument[]): Promise<string[]> => (await keepCapitalDeclarationFiles(docs, readGiven)).kept.map((d) => d.filename);

describe('keepCapitalDeclarationFiles — the files of each site', () => {
  it('all six fund sites keep only capital declaration files, and no other site does', () => {
    const marked = listProviderSpecs()
      .filter((s) => s.keepsOnlyCapitalDeclarationFiles)
      .map((s) => s.id)
      .sort();
    assert.deepEqual(marked, ['altshuler_shaham', 'harel', 'meitav', 'menora_mivtachim', 'migdal', 'phoenix']);
  });

  it('the words with the words of the line reversed, and with the letters reversed, are kept', async () => {
    assert.deepEqual(
      await keptNames([
        textFile('words.pdf', 'הון: להצהרת מס אישור', 'חיים/פנסיה'),
        textFile('letters.pdf', [...CERTIFICATE].reverse().join(''), 'חיים/פנסיה'),
        textFile('none.pdf', 'אישור מס עבור קרן השתלמות', 'חיים/פנסיה'),
      ]),
      ['words.pdf', 'letters.pdf'],
    );
  });

  it('a reader that throws counts as no text', async () => {
    const { decisions } = await keepCapitalDeclarationFiles([textFile('locked.pdf', new Error('cannot open'), 'פנסיה')], readGiven);
    assert.deepEqual(decisions.map((d) => d.reason), ['no_text']);
  });

  it('a copy of a dropped file is dropped with the reason of that file', async () => {
    const first = textFile('list.pdf', 'פירוט הפקדות', 'פנסיה');
    const { decisions } = await keepCapitalDeclarationFiles([first, { ...first }], readGiven);
    assert.deepEqual(decisions.map((d) => d.reason), ['words_not_found', 'words_not_found']);
  });

  it('Altshuler Shaham: a short report and a list of deposits from the "פנסיה" tab', async () => {
    assert.deepEqual(
      await keptNames([textFile('short.pdf', `דוח שנתי מקוצר\n${CERTIFICATE}`, 'פנסיה'), textFile('deposits.pdf', 'פירוט הפקדות לשנת 2025', 'פנסיה')]),
      ['short.pdf'],
    );
  });

  it('Altshuler Shaham: two pension funds in two files, both with the words', async () => {
    assert.deepEqual(
      await keptNames([
        textFile('fund-1.pdf', `קרן פנסיה מקיפה\n${CERTIFICATE}`, 'פנסיה'),
        textFile('fund-2.pdf', `קרן פנסיה כללית\n${CERTIFICATE}`, 'פנסיה'),
      ]),
      ['fund-1.pdf', 'fund-2.pdf'],
    );
  });

  it('Harel: a study fund with three accounts — the tax certificate is kept, the three short reports are dropped', async () => {
    const docs = [
      textFile('certificate.pdf', `אישור מס עבור קרן השתלמות:\n${CERTIFICATE}`, 'גמל והשתלמות'),
      textFile('short-1.pdf', 'דוח תקופתי מקוצר — חשבון 111', 'גמל והשתלמות'),
      textFile('short-2.pdf', 'דוח תקופתי מקוצר — חשבון 222', 'גמל והשתלמות'),
      textFile('short-3.pdf', 'דוח תקופתי מקוצר — חשבון 333', 'גמל והשתלמות'),
    ];
    assert.deepEqual(await keptNames(docs), ['certificate.pdf']);
  });

  it('Harel: a pension fund short report whose second page holds the words is kept', async () => {
    assert.deepEqual(await keptNames([textFile('pension.pdf', `עמוד 1\nדוח שנתי לעמית בקרן הפנסיה\nעמוד 2\n${CERTIFICATE}`, 'פנסיה')]), ['pension.pdf']);
  });

  it('Harel: a life policy with no savings is dropped as "words not found"; no file left means no document', async () => {
    const { kept, decisions } = await keepCapitalDeclarationFiles([textFile('risk.pdf', 'אישור מס על תשלום פרמיה', 'פוליסות חיים')], readGiven);
    assert.deepEqual(kept, []);
    assert.deepEqual(decisions, [{ name: 'risk.pdf', place: 'פוליסות חיים', kept: false, reason: 'words_not_found' }]);
  });

  it('Phoenix: a pension fund, managers insurance and a risk policy of the sector "חיים/פנסיה"', async () => {
    const docs = [
      textFile('pension.pdf', `שם קרן הפנסיה: הפניקס פנסיה מקיפה\n${CERTIFICATE}`, 'חיים/פנסיה'),
      textFile('managers.pdf', `שם חברת הביטוח: הפניקס חברה לביטוח\n${CERTIFICATE}`, 'חיים/פנסיה'),
      textFile('risk.pdf', 'ביטוח חיים ללא מרכיב חיסכון', 'חיים/פנסיה'),
    ];
    assert.deepEqual(await keptNames(docs), ['pension.pdf', 'managers.pdf']);
  });

  it('Phoenix: a car insurance file of the sector "ביטוח כללי" is dropped', async () => {
    const { decisions } = await keepCapitalDeclarationFiles([textFile('car.pdf', 'פוליסת ביטוח רכב מקיף לשנת 2025', 'ביטוח כללי')], readGiven);
    assert.deepEqual(decisions.map((d) => [d.place, d.reason]), [['ביטוח כללי', 'words_not_found']]);
  });

  it('Phoenix: the short report and the one-page tax certificate of one pension fund are both kept', async () => {
    const docs = [
      textFile('short.pdf', `דוח מקוצר לשנת 2025\n${CERTIFICATE}`, 'חיים/פנסיה', 'דוח מקוצר לשנת 2025'),
      textFile('certificate.pdf', `אישור מס פנסיה לשנת 2025\n${CERTIFICATE}`, 'חיים/פנסיה', 'אישור מס פנסיה לשנת 2025'),
    ];
    assert.deepEqual(await keptNames(docs), ['short.pdf', 'certificate.pdf']);
  });

  it('Migdal: the short reports of two pension funds are both kept', async () => {
    const docs = [
      textFile('personal.pdf', `דוח שנתי מקוצר לעמית -מקפת אישית\n${CERTIFICATE}`, 'דוח שנתי מקוצר / פנסיה'),
      textFile('supplementary.pdf', `דוח שנתי מקוצר לעמית -מקפת משלימה\n${CERTIFICATE}`, 'דוח שנתי מקוצר / פנסיה'),
    ];
    assert.deepEqual(await keptNames(docs), ['personal.pdf', 'supplementary.pdf']);
  });

  it('Migdal: a short report of a life insurance product, with no capital declaration paragraph, is dropped', async () => {
    assert.deepEqual(await keptNames([textFile('risk.pdf', 'דוח שנתי מקוצר למבוטח\nאישור מס על תשלום פרמיה לשנת המס 2025', 'דוח שנתי מקוצר / ביטוח חיים')]), []);
  });

  it('Meitav: the short report of a pension card, and of two pension cards', async () => {
    assert.deepEqual(await keptNames([textFile('pension.pdf', `דוח שנתי מקוצר דצמבר 2025\n${CERTIFICATE}`, 'פנסיה')]), ['pension.pdf']);
    assert.deepEqual(
      await keptNames([
        textFile('card-1.pdf', `מיטב פנסיה מקיפה\n${CERTIFICATE}`, 'פנסיה'),
        textFile('card-2.pdf', `מיטב פנסיה כללית\n${CERTIFICATE}`, 'פנסיה'),
      ]),
      ['card-1.pdf', 'card-2.pdf'],
    );
  });

  it('Meitav: a file of a card with an unknown name, without the words, is dropped', async () => {
    const { decisions } = await keepCapitalDeclarationFiles([textFile('unknown.pdf', 'דוח שנתי מקוצר דצמבר 2025', 'חיסכון לכל ילד')], readGiven);
    assert.deepEqual(decisions, [{ name: 'unknown.pdf', place: 'חיסכון לכל ילד', kept: false, reason: 'words_not_found' }]);
  });

  it('Menora: the short reports of two pension funds are kept, a risk policy of "ביטוח חיים" is dropped', async () => {
    const docs = [
      textFile('comprehensive.pdf', `מנורה מבטחים פנסיה מקיפה\n${CERTIFICATE}`, 'פנסיה'),
      textFile('supplementary.pdf', `מנורה מבטחים משלימה\n${CERTIFICATE}`, 'פנסיה'),
      textFile('risk.pdf', 'דוח שנתי למבוטח בביטוח חיים (ללא מרכיב חיסכון)', 'ביטוח חיים'),
    ];
    assert.deepEqual(await keptNames(docs), ['comprehensive.pdf', 'supplementary.pdf']);
  });
});

describe('filesFilteredDetail — the trace step of a filtered download', () => {
  it('holds the four values of every downloaded file, the counts, and no line of a file', async () => {
    const secret = 'ישראל ישראלי 123456782';
    const docs = [
      textFile('short.pdf', `${secret}\n${CERTIFICATE}`, 'פנסיה', 'דוח שנתי מקוצר ואישורי מס'),
      textFile('deposits.pdf', `${secret}\nפירוט הפקדות`, 'פנסיה', 'פירוט הפקדות'),
      textFile('scan.pdf', '', 'גמל', 'אישור'),
      { ...textFile('short.pdf', `${secret}\n${CERTIFICATE}`, 'גמל', 'דוח שנתי מקוצר ואישורי מס') },
    ];
    const { decisions } = await keepCapitalDeclarationFiles(docs, readGiven);
    const detail = filesFilteredDetail('altshuler_shaham', 'דני', decisions);
    assert.deepEqual(detail, {
      clientName: 'דני',
      provider: 'altshuler_shaham',
      kept: 1,
      dropped: 3,
      files: [
        { name: 'דוח שנתי מקוצר ואישורי מס', place: 'פנסיה', kept: true, reason: 'words_found' },
        { name: 'פירוט הפקדות', place: 'פנסיה', kept: false, reason: 'words_not_found' },
        { name: 'אישור', place: 'גמל', kept: false, reason: 'no_text' },
        { name: 'דוח שנתי מקוצר ואישורי מס', place: 'גמל', kept: false, reason: 'copy' },
      ],
    });
    for (const file of detail.files) assert.deepEqual(Object.keys(file).sort(), ['kept', 'name', 'place', 'reason']);
    assert.equal(JSON.stringify(detail).includes('ישראל ישראלי'), false);
    assert.equal(JSON.stringify(detail).includes('123456782'), false);
  });

  it('is written also when nothing was dropped', async () => {
    const { decisions } = await keepCapitalDeclarationFiles([textFile('short.pdf', CERTIFICATE, 'פנסיה')], readGiven);
    assert.deepEqual(filesFilteredDetail('meitav', null, decisions), {
      clientName: null,
      provider: 'meitav',
      kept: 1,
      dropped: 0,
      files: [{ name: 'short.pdf', place: 'פנסיה', kept: true, reason: 'words_found' }],
    });
  });
});

// openspec `document-fetch`, "the lists a site showed stay in the trace": the
// filter step is written also when no file is kept, so it carries the lists.
describe('siteListsDetail — the lists of the reports page on a trace step', () => {
  const lists = [
    { list: 'מוצר (דוח שנתי מקוצר)', options: ['כל המוצרים', 'פנסיה', 'בריאות', 'השתלמות'] },
    { list: 'שנה', options: ['כל השנים', '2025'] },
  ];

  it('is one line of text per list', () => {
    assert.deepEqual(siteListsDetail(lists), {
      siteLists: ['מוצר (דוח שנתי מקוצר): כל המוצרים · פנסיה · בריאות · השתלמות', 'שנה: כל השנים · 2025'],
    });
  });

  it('adds no key when the runner sent no list', () => {
    assert.deepEqual(siteListsDetail([]), {});
    assert.deepEqual({ ...filesFilteredDetail('migdal', null, []), ...siteListsDetail([]) }, filesFilteredDetail('migdal', null, []));
  });

  it('keeps the lists of a download on its list of documents', () => {
    const docs: FetchedDocument[] = [];
    assert.deepEqual(siteListsOf(docs), []);
    noteSiteLists(docs, lists);
    assert.deepEqual(siteListsOf(docs), lists);
  });
});
