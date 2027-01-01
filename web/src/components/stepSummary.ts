/**
 * "What this step did": turns one audit row's detail into labelled rows for
 * the step detail modal. Pure (no React, no i18n) so it is unit-tested from
 * the root test suite; the modal resolves each row's `key` to a Hebrew label.
 *
 * Known actions get a hand-written mapping for their nested structures (the
 * apply_* steps, evidence objects). Every key the mapping did not consume, and
 * every action without a mapping, falls through to the generic renderer so
 * nothing recorded is hidden. `clientName` is always dropped (every row
 * repeats it); `result`, `reason` and `checks` are rendered by the modal
 * header / checks section, never here.
 */

import { ANNUAL_REPORT_TOOL_STEPS, CAPITAL_TOOL_STEPS } from './stepGlyph.js';
import { pageRuns } from './childPages.js';

export type SummaryRow = { key: string; value: string } | { key: string; items: string[] };

type Detail = Record<string, unknown>;

const HEADER_KEYS = new Set(['clientName', 'result', 'reason', 'checks']);

/** The role of a document party, as the parties row shows it (openspec `document-extraction`). */
const PARTY_ROLE_HE: Record<string, string> = { owner: 'בעלים', counterparty: 'הצד השני', other: 'אחר' };
/** Whom the identity rule resolved a party as. */
const PARTY_RESOLVED_HE: Record<string, string> = {
  client: 'הלקוח',
  spouse: 'בן/בת הזוג',
  adopted: 'בן/בת הזוג (נרשמו מהמסמך הזה)',
  co_owner: 'בעלים נוסף',
  uncompared: 'לא ניתן להשוות (אין ת"ז רשומה ללקוח)',
  none: '',
};

const isRecord = (v: unknown): v is Detail => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);
const strList = (v: unknown): string[] | null => (Array.isArray(v) && v.every((x) => typeof x === 'string') ? (v as string[]) : null);

/** A document reference: `name` when recorded, else the id (old rows). */
function docLabel(row: unknown): string {
  if (typeof row === 'string') return row;
  if (!isRecord(row)) return JSON.stringify(row);
  return str(row['name']) ?? str(row['id']) ?? JSON.stringify(row);
}

/** The quote of an evidence object (`{message_id, quote}` / `{source:'form', question, quote}` / `{source:'form_empty', question}`). */
function evidenceText(v: unknown): string | null {
  if (!isRecord(v)) return null;
  const quote = str(v['quote']);
  const question = str(v['question']);
  if (quote && question) return `${question}: "${quote}"`;
  if (quote) return `"${quote}"`;
  if (question) return question;
  return null;
}

function primitiveText(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  if (typeof v === 'string') return v === '' ? null : v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  return null;
}

/** Generic rendering of one detail key. */
function genericRow(key: string, v: unknown): SummaryRow | null {
  const text = primitiveText(v);
  if (text !== null) return { key, value: text };
  if (v === null || v === undefined) return null;
  if (Array.isArray(v)) {
    if (v.length === 0) return null;
    const list = strList(v);
    return { key, items: list ?? v.map((x) => primitiveText(x) ?? JSON.stringify(x)) };
  }
  if (isRecord(v)) {
    const ev = evidenceText(v);
    return { key, value: ev ?? JSON.stringify(v) };
  }
  return { key, value: String(v) };
}

/** Rows for the keys a mapping consumed; returns the rows and the consumed keys. */
type Mapping = (d: Detail) => { rows: SummaryRow[]; consumed: string[] };

const list = (key: string, items: string[] | null): SummaryRow[] => (items && items.length > 0 ? [{ key, items }] : []);

/** A list row that says "none" (a dash) instead of disappearing when the list is empty. */
const listOrNone = (key: string, v: unknown): SummaryRow => {
  const items = strList(v) ?? [];
  return items.length > 0 ? { key, items } : { key, value: '—' };
};
const yesNo = (key: string, v: unknown): SummaryRow => ({ key, value: v === true ? 'כן' : 'לא' });

/** The kind of accountant notification, in Hebrew (`detail.kind` of an accountant-email row). */
const ACCOUNTANT_EMAIL_KIND_HE: Record<string, string> = {
  goal_complete: 'כל המסמכים התקבלו',
  claimed_documents: 'הלקוח מסר מסמכים שלא דרך השיחה — נדרש אישור',
  verification_problem: 'מסמך לא עבר אימות אוטומטי',
  overdue: 'תאריך היעד עבר',
  team_question: 'שאלה של הסוכן לצוות',
  team_question_reminder: 'תזכורת: שאלה של הסוכן לצוות עדיין פתוחה',
};

const accountantEmailRows: Mapping = (d) => {
  const rows: SummaryRow[] = [];
  const kind = str(d['kind']);
  if (kind) rows.push({ key: 'kind', value: ACCOUNTANT_EMAIL_KIND_HE[kind] ?? kind });
  for (const key of ['to', 'subject', 'body', 'error'] as const) {
    const v = str(d[key]);
    if (v) rows.push({ key, value: v });
  }
  return { rows, consumed: ['kind', 'to', 'subject', 'body', 'error'] };
};

const MAPPINGS: Record<string, Mapping> = {
  // The provider adapter's translation of a request (openspec
  // `conversation-trace`): every list is shown even when empty, so the
  // reader sees "nothing removed" rather than a missing row.
  translate_request: (d) => ({
    rows: [
      ...(str(d['provider']) ? [{ key: 'provider', value: str(d['provider'])! }] : []),
      ...(str(d['purpose']) ? [{ key: 'purpose', value: str(d['purpose'])! }] : []),
      ...(str(d['model']) ? [{ key: 'model', value: str(d['model'])! }] : []),
      yesNo('schema_changed', d['schema_changed']),
      listOrNone('null_removed', d['null_removed']),
      listOrNone('required_dropped', d['required_dropped']),
      listOrNone('keywords_stripped', d['keywords_stripped']),
      listOrNone('additional_properties_forced', d['additional_properties_forced']),
      listOrNone('omitted', d['omitted']),
      yesNo('tools_strict', d['tools_strict']),
    ],
    consumed: ['provider', 'purpose', 'model', 'schema_changed', 'null_removed', 'required_dropped', 'keywords_stripped', 'additional_properties_forced', 'omitted', 'tools_strict'],
  }),
  // The nulls the adapter put back into the answer; an empty list says so.
  restore_answer: (d) => ({
    rows: [
      ...(str(d['provider']) ? [{ key: 'provider', value: str(d['provider'])! }] : []),
      ...(str(d['purpose']) ? [{ key: 'purpose', value: str(d['purpose'])! }] : []),
      ...(str(d['model']) ? [{ key: 'model', value: str(d['model'])! }] : []),
      listOrNone('filled', d['filled']),
    ],
    consumed: ['provider', 'purpose', 'model', 'filled'],
  }),
  // The primary model did not answer and the backup took the call (openspec
  // `llm-model-settings`): both sides of the switch and why.
  // The client's work stopped on a provider outage hold (openspec `llm-provider-outage`): which provider, why, what waited.
  'outage.held': (d) => ({
    rows: [
      ...(str(d['provider']) ? [{ key: 'provider', value: str(d['provider'])! }] : []),
      ...(str(d['kind']) ? [{ key: 'outage_kind', value: str(d['kind'])! }] : []),
      ...(str(d['held']) ? [{ key: 'held', value: str(d['held'])! }] : []),
      // No provider hold: the accountant's dedicated Anthropic keys are all set aside (openspec `accountant-anthropic-key`).
      ...(str(d['scope']) ? [{ key: 'hold_scope', value: str(d['scope'])! }] : []),
      ...(str(d['error']) ? [{ key: 'error', value: str(d['error'])! }] : []),
    ],
    consumed: ['provider', 'kind', 'held', 'scope', 'error'],
  }),
  // A call moved from one of the accountant's dedicated Anthropic keys to the other (openspec `accountant-anthropic-key`).
  api_key_switch: (d) => ({
    rows: (['purpose', 'model', 'from_key', 'to_key', 'failure_reason', 'failure_error'] as const)
      .filter((k) => str(d[k]))
      .map((k) => ({ key: k, value: str(d[k])! })),
    consumed: ['purpose', 'model', 'from_key', 'to_key', 'failure_reason', 'failure_error'],
  }),
  fallback_model: (d) => ({
    rows: (['purpose', 'from_model', 'from_provider', 'to_model', 'to_provider', 'failure_reason', 'failure_error'] as const)
      .filter((k) => str(d[k]))
      .map((k) => ({ key: k, value: str(d[k])! })),
    consumed: ['purpose', 'from_model', 'from_provider', 'to_model', 'to_provider', 'failure_reason', 'failure_error'],
  }),
  apply_resolutions: (d) => {
    const rows = Array.isArray(d['rows']) ? d['rows'] : [];
    const items = rows.map((r) => {
      if (!isRecord(r)) return docLabel(r);
      const parts = [docLabel(r), str(r['resolution'])].filter((x): x is string => !!x);
      const quote = str(r['quote']);
      const instances = strList(r['instances']);
      let text = parts.join(' — ');
      if (instances && instances.length > 0) text += ` · ${instances.join(', ')}`;
      if (quote) text += ` · "${quote}"`;
      return text;
    });
    return { rows: list('resolved_documents', items), consumed: ['rows', 'count'] };
  },
  apply_additions: (d) => {
    const entries = Array.isArray(d['entries']) ? d['entries'] : [];
    const items = entries.map((e) => {
      if (!isRecord(e)) return JSON.stringify(e);
      const anchor = str(e['anchorName']) ?? str(e['anchorId']) ?? '?';
      const instances = strList(e['instances']) ?? [];
      const quote = str(e['quote']);
      return quote ? `${anchor}: ${instances.join(', ')} · "${quote}"` : `${anchor}: ${instances.join(', ')}`;
    });
    return { rows: list('added_instances', items), consumed: ['entries', 'count'] };
  },
  apply_retirements: (d) => {
    const rows = Array.isArray(d['rows']) ? d['rows'] : [];
    const items = rows.map((r) => {
      const quote = isRecord(r) ? str(r['quote']) : null;
      return quote ? `${docLabel(r)} · "${quote}"` : docLabel(r);
    });
    return { rows: list('retired_documents', items), consumed: ['rows', 'count'] };
  },
  apply_stated_costs: (d) => {
    const rows = Array.isArray(d['rows']) ? d['rows'] : [];
    const items = rows.map((r) => {
      if (!isRecord(r)) return JSON.stringify(r);
      const amount = typeof r['amount'] === 'number' ? r['amount'].toLocaleString('en-US') : str(r['amount']) ?? '?';
      const quote = str(r['quote']);
      const head = `${docLabel(r)}: ${amount} ${str(r['currency']) ?? ''}`.trim();
      return quote ? `${head} · "${quote}"` : head;
    });
    return { rows: list('stated_costs', items), consumed: ['rows', 'count'] };
  },
  apply_vehicle_declarations: (d) => {
    const rows = Array.isArray(d['rows']) ? d['rows'] : [];
    const items = rows.map((r) => {
      if (!isRecord(r)) return JSON.stringify(r);
      const facts = str(r['factsLine']);
      const quote = str(r['quote']);
      const head = facts ? `${docLabel(r)}: ${facts}` : docLabel(r);
      return quote ? `${head} · "${quote}"` : head;
    });
    return { rows: list('vehicle_declarations', items), consumed: ['rows', 'count'] };
  },
  apply_collections: (d) => {
    const pairs = Array.isArray(d['pairs']) ? d['pairs'] : [];
    const pairItems = pairs.map((p) => {
      if (!isRecord(p)) return JSON.stringify(p);
      const file = str(p['fileName']) ?? str(p['fileId']) ?? '?';
      const doc = str(p['documentName']) ?? str(p['documentId']) ?? '?';
      return `${file} → ${doc}`;
    });
    const refused = Array.isArray(d['refused']) ? d['refused'] : [];
    const refusedItems = refused.map((r) => {
      if (!isRecord(r)) return JSON.stringify(r);
      const file = str(r['fileName']) ?? str(r['fileId']) ?? '?';
      const doc = str(r['documentName']) ?? str(r['documentId']) ?? '?';
      return `${file} ↛ ${doc} (${str(r['reason']) ?? '?'})`;
    });
    // The per-company split of an item that named no company (openspec `unlisted-files`).
    const split = isRecord(d['split']) ? d['split'] : {};
    const renamedItems = (Array.isArray(split['renamed']) ? split['renamed'] : []).map((r) => {
      if (!isRecord(r)) return JSON.stringify(r);
      return `${str(r['oldName']) ?? str(r['documentId']) ?? '?'} → ${str(r['newName']) ?? '?'}`;
    });
    const createdItems = (Array.isArray(split['created']) ? split['created'] : []).map((c) => {
      if (!isRecord(c)) return JSON.stringify(c);
      // A row the employer stage made says which employer's fund it is.
      const employer = str(c['employer']);
      return `${str(c['name']) ?? str(c['documentId']) ?? '?'} ← ${str(c['fileName']) ?? str(c['fileId']) ?? '?'}${employer ? ` (${employer})` : ''}`;
    });
    return {
      rows: [
        ...list('collected', strList(d['collectedNames']) ?? strList(d['collected'])),
        ...list('claimed', strList(d['claimedNames']) ?? strList(d['claimed'])),
        ...list('proposed', strList(d['proposedNames']) ?? strList(d['proposed'])),
        ...list('pairs', pairItems),
        ...list('refused_ties', refusedItems),
        ...list('renamed_by_company', renamedItems),
        ...list('created_by_company', createdItems),
      ],
      consumed: ['collected', 'collectedNames', 'claimed', 'claimedNames', 'proposed', 'proposedNames', 'pairs', 'refused', 'split'],
    };
  },
  'document.collected': (d) => ({
    rows: list('documents', strList(d['names']) ?? strList(d['documentIds'])),
    consumed: ['names', 'documentIds'],
  }),
  'document.claimed': (d) => ({
    rows: list('documents', strList(d['names']) ?? strList(d['documentIds'])),
    consumed: ['names', 'documentIds'],
  }),
  withhold_reply: (d) => ({
    rows: list('documents', strList(d['names']) ?? strList(d['documentIds'])),
    consumed: ['names', 'documentIds'],
  }),
  // The type's own extraction fields, by Hebrew label (openspec `document-extraction`).
  verify_extraction: (d) => {
    const fields = Array.isArray(d['fields']) ? d['fields'] : [];
    const items = fields.map((f) => {
      if (!isRecord(f)) return JSON.stringify(f);
      const label = str(f['label']) ?? str(f['key']) ?? '?';
      const value = f['value'];
      // A year (a small integer) is shown plain; a money value with grouping.
      const text =
        value === null || value === undefined || value === ''
          ? 'לא נמצא'
          : typeof value === 'number'
            ? Number.isInteger(value) && value >= 1000 && value <= 9999 && str(f['key'])?.endsWith('_year')
              ? String(value)
              : value.toLocaleString('en-US')
            : String(value);
      return `${label}: ${text}`;
    });
    // The parties the extraction listed (openspec `document-extraction`):
    // "name · role · masked id · resolved as". Old rows have no parties.
    const parties = Array.isArray(d['parties']) ? d['parties'] : [];
    const partyItems = parties.map((p) => {
      if (!isRecord(p)) return JSON.stringify(p);
      const name = str(p['name']) ?? 'לא מצוין';
      const role = PARTY_ROLE_HE[str(p['role']) ?? ''] ?? str(p['role']) ?? '?';
      const id = str(p['masked_id']);
      const resolved = PARTY_RESOLVED_HE[str(p['resolved']) ?? ''] ?? str(p['resolved']) ?? '';
      return [name, role, id, resolved].filter((s): s is string => !!s).join(' · ');
    });
    return { rows: [...list('extracted_fields', items), ...list('parties', partyItems)], consumed: ['fields', 'parties'] };
  },
  // A platform email to the accountant (openspec `conversation-trace`): the
  // kind in plain words, then the email as sent. Old rows carry no body.
  'email.accountant_sent': accountantEmailRows,
  'email.accountant_failed': accountantEmailRows,
  'planner.rerun_after_verification': (d) => {
    const documents = Array.isArray(d['documents']) ? d['documents'] : [];
    const items = documents.map((r) => (isRecord(r) ? `${docLabel(r)} — ${str(r['outcome']) ?? '?'}` : docLabel(r)));
    return { rows: list('documents', items), consumed: ['documents'] };
  },
  // The admin's repair (openspec `tied-rows-repair`): every row it checked
  // with its outcome, and whether the client's list is now fully settled.
  'repair.tied_rows_checked': (d) => {
    const documents = Array.isArray(d['documents']) ? d['documents'] : [];
    const items = documents.map((r) => (isRecord(r) ? `${docLabel(r)} — ${str(r['outcome']) ?? '?'}` : docLabel(r)));
    return { rows: [...list('documents', items), ...(typeof d['listSettled'] === 'boolean' ? [yesNo('listSettled', d['listSettled'])] : [])], consumed: ['documents', 'listSettled'] };
  },
};

/**
 * A tool-call step (openspec `conversation-trace`): the detail is flat, so
 * the generic renderer lists the parameters and the outcome as recorded; here
 * the `tool` key (the row's own name) is dropped and the booleans read yes/no.
 */
const toolStepRows: Mapping = (d) => ({
  rows: (['applied', 'rolled', 'alreadyProvided', 'refused', 'beforeVerdict'] as const).filter((k) => typeof d[k] === 'boolean').map((k) => yesNo(k, d[k])),
  // The modal shows the call as sent, the check that refused it and the refusal in parts of their own (toolStepView.ts).
  consumed: ['tool', 'applied', 'rolled', 'alreadyProvided', 'refused', 'beforeVerdict', 'args', 'refusedBy', ...(d['refused'] === true || d['outcome'] === 'refused' ? ['refusal'] : [])],
});
for (const tool of ['set_required', 'resolve_document' /* pre-rename rows */, 'add_instance', 'retire_document', 'set_company', 'record_answer', 'state_cost', 'state_vehicle', 'attestation', 'tie_file', 'mark_collected', 'send_whatsapp_text', 'send_whatsapp_template', 'goal_complete', 'client_declined', 'wait', 'document_fetch', 'tax_fetch' /* pre-rename rows */, 'conclude', 'ask_team', 'create_future_reminder', 'remove_future_reminder', 'stop_weekly_reminders', 'ask_next_questionnaire_question', ...ANNUAL_REPORT_TOOL_STEPS, ...CAPITAL_TOOL_STEPS]) {
  MAPPINGS[tool] = toolStepRows;
}

// A person closed the agent's question to the team (openspec `team-questions`):
// how, in plain words, then the rest of the detail as recorded.
const TEAM_QUESTION_HOW_HE: Record<string, string> = { answered: 'נענתה — הסוכן ימסור ללקוח', handled_outside: 'טופלה ישירות מול הלקוח' };
MAPPINGS['team_question.closed'] = (d) => ({
  rows: [{ key: 'how', value: TEAM_QUESTION_HOW_HE[str(d['how']) ?? ''] ?? str(d['how']) ?? '?' }],
  consumed: ['how'],
});

// validate_page_orientation and file.pages_turned (openspec
// `upright-scanned-pages`): the pages of a scanned PDF that the model listed
// as not upright, and the turn code gave each of them. Pages with the same
// direction share one line: "עמודים 1–5 — …".
const TEXT_TOP_SIDE_HE: Record<string, string> = {
  left: 'ראש הטקסט בצד שמאל של העמוד',
  right: 'ראש הטקסט בצד ימין של העמוד',
  bottom: 'העמוד הפוך',
};
const PAGE_TURN_HE: Record<string, string> = {
  '90': 'רבע סיבוב עם כיוון השעון',
  '180': 'חצי סיבוב',
  '270': 'רבע סיבוב נגד כיוון השעון',
};
const PAGES_NOT_TURNED_HE: Record<string, string> = {
  cannot_turn: 'העמודים לא סובבו — הקוד לא הצליח לסובב את העמודים בקובץ; הקובץ נשאר כפי שהתקבל',
  store_failed: 'העמודים לא סובבו — שמירת העותק הישר נכשלה; הקובץ נשאר כפי שהתקבל',
};
/** One line per direction, in the order the directions first appear: the pages that share it, then its words. */
function pagesByDirection(entries: readonly Detail[], field: string, words: Record<string, string>): string[] {
  const groups = new Map<string, number[]>();
  for (const entry of entries) {
    const page = entry['page'];
    if (typeof page !== 'number') continue;
    const direction = String(entry[field] ?? '?');
    groups.set(direction, [...(groups.get(direction) ?? []), page]);
  }
  return [...groups].map(([direction, pages]) => `${pages.length === 1 ? 'עמוד' : 'עמודים'} ${pageRuns([...pages].sort((a, b) => a - b))} — ${words[direction] ?? direction}`);
}
const fileWithPages = (d: Detail): string => {
  const pageCount = typeof d['pageCount'] === 'number' ? d['pageCount'] : null;
  return `${str(d['filename']) ?? '?'}${pageCount === null ? '' : ` · ${pageCount} עמודים`}`;
};
MAPPINGS['validate_page_orientation'] = (d) => {
  const pages = Array.isArray(d['turnedPages']) ? d['turnedPages'].filter(isRecord) : [];
  const items = pagesByDirection(pages, 'side', TEXT_TOP_SIDE_HE);
  return {
    rows: [
      { key: 'page_orientation_file', value: fileWithPages(d) },
      items.length > 0 ? { key: 'page_orientation_pages', items } : { key: 'page_orientation_pages', value: 'אין — כל העמודים ישרים' },
    ],
    consumed: ['filename', 'pageCount', 'turnedPageCount', 'turnedPages'],
  };
};
MAPPINGS['file.pages_turned'] = (d) => {
  const pages = Array.isArray(d['pages']) ? d['pages'].filter(isRecord) : [];
  const count = typeof d['turnedPageCount'] === 'number' ? d['turnedPageCount'] : pages.length;
  const reason = str(d['reason']);
  const turned = d['result'] === true;
  return {
    rows: [
      { key: 'pages_turned_file', value: fileWithPages(d) },
      {
        key: 'pages_turned_result',
        value: turned
          ? `${count === 1 ? 'עמוד אחד סובב' : `${count} עמודים סובבו`}; הקובץ כפי שהתקבל נשמר`
          : ((reason && PAGES_NOT_TURNED_HE[reason]) ?? `העמודים לא סובבו${reason ? ` — ${reason}` : ''}`),
      },
      ...list('pages_turned_pages', pagesByDirection(pages, 'degrees', PAGE_TURN_HE)),
    ],
    consumed: ['fileId', 'filename', 'pageCount', 'turnedPageCount', 'pages'],
  };
};

// The product read of a website download (openspec `harel-provident-fund-kind`,
// `phoenix-provident-fund-kind`, `pension-all-year-files`): one line per
// account whose files were read — the place on the site, the product decided,
// how it was decided (by code from words in the text of the file, or by a
// file_classification call), the file that decided it, and what happened: the
// list item the files went to, or that they were left out and why; or that the
// product could not be read. A site that gives no account number (Phoenix) has
// one line per file, labelled by the file name.
// document_fetch.file_split: how code read and cut one downloaded fund file
// (openspec `altshuler-fetch`) — the product of each page, the parts and the
// list item of each part.
const FUND_PRODUCT_HE: Record<string, string> = {
  study_fund: 'קרן השתלמות',
  provident_fund: 'קופת גמל',
  investment_provident_fund: 'קופת גמל להשקעה',
  pension_fund: 'קרן פנסיה',
};
const FUND_TITLE_KIND_HE: Record<string, string> = { annual_report: 'כותרת דוח שנתי', tax_certificate: 'כותרת אישור מס' };
const FILE_NOT_CUT_HE: Record<string, string> = {
  one_product: 'לא נחתך — הקובץ מחזיק מוצר אחד',
  no_title: 'לא נחתך — הקוד לא מצא בקובץ כותרת של קופה; הקובץ נקרא בקריאת מודל (file_classification)',
  two_products_on_a_page: 'לא נחתך — עמוד אחד מדפיס כותרות של שני מוצרים',
  too_many_pages: 'לא נחתך — הקובץ ארוך מכדי לקרוא את כל עמודיו',
  cut_failed: 'לא נחתך — החיתוך או שמירת החלקים נכשלו; הקובץ נמסר שלם',
};
const fundProductHe = (v: unknown): string => {
  const key = str(v);
  return key ? (FUND_PRODUCT_HE[key] ?? key) : 'מוצר לא נקבע';
};
MAPPINGS['document_fetch.file_split'] = (d) => {
  const pages = Array.isArray(d['pages']) ? d['pages'].filter(isRecord) : [];
  const parts = Array.isArray(d['parts']) ? d['parts'].filter(isRecord) : [];
  const pageCount = typeof d['pageCount'] === 'number' ? d['pageCount'] : null;
  const cut = d['cut'] === true;
  const reason = str(d['notCutBecause']);
  const pageItems = pages.map((p) => {
    const titleKind = str(p['titleKind']);
    const title = str(p['title']);
    const how = titleKind ? `${FUND_TITLE_KIND_HE[titleKind] ?? titleKind} "${title ?? '?'}"` : p['product'] ? 'בלי כותרת — שייך לעמוד שלפניו' : 'לא נקבע';
    return `עמוד ${String(p['page'] ?? '?')} — ${p['product'] ? fundProductHe(p['product']) : 'מוצר לא נקבע'} · ${how}`;
  });
  const partItems = parts.map((p) => {
    const partPages = Array.isArray(p['pages']) ? p['pages'].filter((n): n is number => typeof n === 'number') : [];
    const where = partPages.length > 0 ? `עמודים ${pageRuns(partPages)}` : 'הקובץ כולו';
    const item = str(p['item']);
    const filed = item ? `פריט ברשימה: ${item}${p['created'] === true ? ' (נוצר במסירה הזו)' : ''}` : 'לא שויך לפריט ברשימה';
    return `${fundProductHe(p['product'])} · ${where} · ${filed}`;
  });
  const model = isRecord(d['modelRead']) ? d['modelRead'] : null;
  const modelItem = model ? str(model['item']) : null;
  const rows: SummaryRow[] = [
    { key: 'file_split_file', value: `${str(d['filename']) ?? '?'}${pageCount === null ? '' : ` · ${pageCount} עמודים`}` },
    { key: 'file_split_result', value: cut ? `נחתך ל-${parts.length} קבצים, אחד לכל מוצר` : ((reason && FILE_NOT_CUT_HE[reason]) ?? reason ?? 'לא נחתך') },
    ...list('file_split_pages', pageItems),
    ...list('file_split_parts', partItems),
    ...(model
      ? [{ key: 'file_split_model_read', value: `סוג המסמך שהמודל זיהה: ${str(model['documentType']) ?? 'לא זוהה'} · ${modelItem ? `הפריט שהמודל ציין: ${modelItem}` : 'המודל לא ציין פריט'}` }]
      : []),
  ];
  return { rows, consumed: ['filename', 'pageCount', 'pages', 'cut', 'notCutBecause', 'parts', 'modelRead'] };
};

const FETCH_KIND_HE: Record<string, string> = {
  pension_annual: 'קופת גמל / פנסיה',
  study_fund_annual: 'קרן השתלמות',
  life_insurance_annual: 'ביטוח מנהלים / פוליסת חיסכון',
  // A place on the site that does not say what the file is (openspec `pension-all-year-files`).
  other: 'מוצר לא ידוע',
};
// The product the text rule named for a file (productOfText.ts · TextProduct).
const TEXT_PRODUCT_HE: Record<string, string> = {
  study_fund: 'קרן השתלמות',
  provident_fund: 'קופת גמל',
  pension_fund: 'קרן פנסיה',
  managers_insurance: 'ביטוח מנהלים / פוליסת חיסכון',
  life_insurance_no_savings: 'ביטוח חיים ללא מרכיב חיסכון',
};
// Why the product read left a file out of the delivery (types.ts · LeftOutReason).
const LEFT_OUT_HE: Record<string, string> = {
  no_savings: 'לא נמסר — ביטוח חיים ללא מרכיב חיסכון אינו מסמך של הרשימה',
  not_a_list_document: 'לא נמסר — התוכן נקרא, ואינו מסמך של הרשימה',
  could_not_be_read: 'לא נמסר — לא ניתן היה לקרוא את הקובץ, לא בקוד ולא בקריאת מודל',
};
MAPPINGS['document_fetch.product_read'] = (d) => {
  const accounts = Array.isArray(d['accounts']) ? d['accounts'].filter(isRecord) : [];
  const items = accounts.map((a) => {
    const number = str(a['accountNumber']);
    const files = Array.isArray(a['files']) ? a['files'] : [];
    const ownFile = str(files[0]);
    const place = str(a['place']);
    const account = `${number ? `חשבון ${number}` : ownFile ? `הקובץ ${ownFile}` : 'קובץ ללא מספר חשבון'}${place ? ` (באתר: ${place})` : ''}`;
    const kind = str(a['kind']);
    const textProduct = str(a['product']);
    const product = (textProduct && TEXT_PRODUCT_HE[textProduct]) ?? (kind && FETCH_KIND_HE[kind]) ?? kind ?? '?';
    const leftOut = str(a['leftOut']);
    const decidedBy = str(a['decidedBy']) ?? '?';
    const decidedFrom = str(a['decidedFrom']);
    const title = str(a['title']) ?? '?';
    // An account holds several files, so the line names the one that decided; a line of one file already names it.
    const inFile = number ? ` בקובץ ${decidedBy}` : '';
    // The title rule of a shared fund group keeps the product words of "אישור מס עבור …"; the rule that names a product keeps the words it found.
    const byCode = textProduct ? `נקבע בקוד, לפי המילים "${title}"${inFile}` : `נקבע בקוד, לפי הכותרת "אישור מס עבור ${title}"${inFile}`;
    if (leftOut) {
      const outcome = LEFT_OUT_HE[leftOut] ?? `לא נמסר — ${leftOut}`;
      // A file nothing could read has no way of deciding to show.
      if (leftOut === 'could_not_be_read') return `${account} — ${outcome}`;
      return `${account} — ${product} · ${decidedFrom === 'file_text' ? byCode : 'נקבע בקריאת מודל (file_classification)'} · ${outcome}`;
    }
    if (a['read'] !== true) return `${account} — נשאר ${product}: לא ניתן היה לקרוא את המוצר מהקבצים`;
    const how =
      decidedFrom === 'file_text'
        ? byCode
        : decidedFrom === 'model'
          ? `נקבע בקריאת מודל (file_classification)${number ? ` של הקובץ ${decidedBy}` : ''}`
          : // A step recorded before the way of the read was stored: every read was a model call.
            `נקבע לפי הקובץ ${decidedBy}`;
    const item = str(a['item']);
    const filed = item ? ` · פריט ברשימה: ${item}${a['created'] === true ? ' (נוצר במסירה הזו)' : ''}` : '';
    return `${account} — ${product} · ${how}${filed}`;
  });
  return { rows: list('product_read_accounts', items), consumed: ['accounts'] };
};

// classify_fetched_file: what code read in one file downloaded from a fund
// site, and what it decided (openspec `document-fetch`). The marks of the
// site's rules are the step's `checks`, drawn by the modal; here: the file, its
// place on the site (shown only), the decision, how it was decided, the list
// item, and for a cut file the product of each page and the files cut from it.
const FETCHED_PRODUCT_HE: Record<string, string> = { ...TEXT_PRODUCT_HE, ...FUND_PRODUCT_HE };
const FETCHED_LEFT_OUT_HE: Record<string, string> = {
  no_savings: 'לא נמסר — ביטוח חיים ללא מרכיב חיסכון אינו מסמך של הרשימה',
  not_a_list_document: 'לא נמסר — המוצר אינו מסמך של הרשימה של הלקוח באתר הזה',
};
const FETCHED_NOT_RECOGNISED_HE: Record<string, string> = {
  no_text: 'אין בקובץ טקסט שניתן לקרוא',
  no_mark: 'אין בקובץ אף סימן מהכללים של האתר הזה',
  two_products: 'הסימנים בקובץ מצביעים על שני מוצרים',
  two_products_on_a_page: 'עמוד אחד מדפיס כותרות של שני מוצרים',
  too_many_pages: 'הקובץ ארוך מכדי לקרוא את כל עמודיו, ועמודיו מצביעים על כמה מוצרים',
  cut_failed: 'הקובץ מחזיק כמה מוצרים, והחיתוך לקובץ לכל מוצר נכשל',
};
const fetchedProductHe = (v: unknown): string => {
  const key = str(v);
  return key ? (FETCHED_PRODUCT_HE[key] ?? key) : 'מוצר לא נקבע';
};
const numbers = (v: unknown): number[] => (Array.isArray(v) ? v.filter((n): n is number => typeof n === 'number') : []);
MAPPINGS['classify_fetched_file'] = (d) => {
  const pages = Array.isArray(d['pages']) ? d['pages'].filter(isRecord) : [];
  const parts = Array.isArray(d['parts']) ? d['parts'].filter(isRecord) : [];
  const pageCount = typeof d['pageCount'] === 'number' ? d['pageCount'] : null;
  const outcome = str(d['outcome']);
  const place = str(d['place']);
  const rowName = str(d['rowName']);
  const cutFrom = isRecord(d['cutFrom']) ? d['cutFrom'] : null;
  const decidedFrom = str(d['decidedFrom']);

  const result =
    outcome === 'cut'
      ? `נחתך ל-${parts.length} קבצים, אחד לכל מוצר`
      : outcome === 'not_recognised'
        ? `לא זוהה — ${FETCHED_NOT_RECOGNISED_HE[str(d['notRecognised']) ?? ''] ?? str(d['notRecognised']) ?? '?'} · הקובץ נשמר ואינו משויך לאף פריט`
        : outcome === 'left_out'
          ? `${fetchedProductHe(d['product'])} · ${FETCHED_LEFT_OUT_HE[str(d['leftOut']) ?? ''] ?? `לא נמסר — ${str(d['leftOut']) ?? '?'}`}`
          : fetchedProductHe(d['product']);
  const how =
    decidedFrom === 'cut' && cutFrom
      ? `נחתך מהקובץ ${str(cutFrom['filename']) ?? '?'} · עמודים ${pageRuns(numbers(cutFrom['pages']))} · לפי כותרות העמודים`
      : decidedFrom === 'account'
        ? `בקוד, לפי קובץ אחר של אותו חשבון: ${str(d['decidedBy']) ?? '?'}`
        : decidedFrom === 'own_marks'
          ? outcome === 'cut'
            ? 'בקוד, לפי הכותרת של כל עמוד בקובץ'
            : 'בקוד, לפי הסימנים שנמצאו בקובץ (מפורטים בבדיקות)'
          : null;
  const item = str(d['item']);
  const pageItems = pages.map((p) => {
    const titleKind = str(p['titleKind']);
    const title = str(p['title']);
    const by = titleKind ? `${FUND_TITLE_KIND_HE[titleKind] ?? titleKind} "${title ?? '?'}"` : p['product'] ? 'בלי כותרת — שייך לעמוד שלפניו' : 'לא נקבע';
    return `עמוד ${String(p['page'] ?? '?')} — ${p['product'] ? fetchedProductHe(p['product']) : 'מוצר לא נקבע'} · ${by}`;
  });
  const partItems = parts.map((p) => {
    const partItem = str(p['item']);
    const filed = partItem ? `פריט ברשימה: ${partItem}${p['created'] === true ? ' (נוצר במסירה הזו)' : ''}` : 'לא שויך לפריט ברשימה';
    return `${fetchedProductHe(p['product'])} · עמודים ${pageRuns(numbers(p['pages']))} · ${filed}`;
  });
  const rows: SummaryRow[] = [
    { key: 'fetched_class_file', value: `${str(d['filename']) ?? '?'}${pageCount === null ? '' : ` · ${pageCount} עמודים`}` },
    ...(place || rowName ? [{ key: 'fetched_class_place', value: [place, rowName].filter(Boolean).join(' · ') }] : []),
    { key: 'fetched_class_result', value: result },
    ...(how ? [{ key: 'fetched_class_how', value: how }] : []),
    // A whole file that was decided, and a file cut from another, have an item of their own; the others have none to show.
    ...(outcome === 'classified'
      ? [{ key: 'fetched_class_item', value: item ? `${item}${d['created'] === true ? ' (נוצר במסירה הזו)' : ''}` : 'לא שויך לפריט ברשימה' }]
      : []),
    ...list('fetched_class_pages', pageItems),
    ...list('fetched_class_parts', partItems),
  ];
  return {
    rows,
    consumed: ['filename', 'pageCount', 'place', 'rowName', 'pages', 'product', 'kind', 'documentType', 'decidedFrom', 'decidedBy', 'outcome', 'leftOut', 'notRecognised', 'cut', 'parts', 'item', 'created', 'cutFrom'],
  };
};

// document_fetch.files_filtered: a site that keeps only capital declaration
// files (openspec `document-fetch`) — every downloaded file, whether it was
// kept, and why. A dropped file is not stored, so the line is all that stays.
const KEEP_REASON_HE: Record<string, string> = {
  words_found: 'נשמר — נמצאו בו המילים "אישור מס להצהרת הון"',
  words_not_found: 'נזרק — המילים "אישור מס להצהרת הון" לא נמצאו בו',
  no_text: 'נזרק — אין בו טקסט שאפשר לקרוא',
  copy: 'נזרק — עותק של קובץ אחר בהורדה הזו',
};
MAPPINGS['document_fetch.files_filtered'] = (d) => {
  const files = Array.isArray(d['files']) ? d['files'].filter(isRecord) : [];
  const items = files.map((file) => {
    const place = str(file['place']);
    const reason = str(file['reason']) ?? '';
    return `${str(file['name']) ?? '?'}${place ? ` (באתר: ${place})` : ''} — ${KEEP_REASON_HE[reason] ?? (file['kept'] === true ? 'נשמר' : 'נזרק')}`;
  });
  const kept = typeof d['kept'] === 'number' ? d['kept'] : files.filter((file) => file['kept'] === true).length;
  const dropped = typeof d['dropped'] === 'number' ? d['dropped'] : files.length - kept;
  return {
    rows: [{ key: 'files_filtered_result', value: `נשמרו ${kept} · נזרקו ${dropped}` }, ...list('files_filtered_files', items)],
    consumed: ['files', 'kept', 'dropped'],
  };
};

/** The labelled rows of one step's detail, mapped keys first, then everything else in recorded order. */
export function stepSummaryOf(action: string, detail: Detail): SummaryRow[] {
  const mapping = MAPPINGS[action];
  const mapped = mapping ? mapping(detail) : { rows: [], consumed: [] };
  const consumed = new Set(mapped.consumed);
  const rest: SummaryRow[] = [];
  for (const [key, value] of Object.entries(detail)) {
    if (HEADER_KEYS.has(key) || consumed.has(key)) continue;
    const row = genericRow(key, value);
    if (row) rest.push(row);
  }
  return [...mapped.rows, ...rest];
}

/** True for an ISO datetime string, so the modal can format it in the viewer's locale. */
export function isIsoDateTime(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value) && !Number.isNaN(Date.parse(value));
}
