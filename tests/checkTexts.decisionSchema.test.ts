import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeChanges,
  normalizeFollowUpMessage,
  validateDocumentFetch,
  validateEvidence,
  validateProvenByFile,
  validateSetCompany,
  validateTeamQuestion,
  type DecisionContext,
  type DecisionResponse,
  type IntakeDecisionState,
  type ResolvedInstance,
  type ResolvableRow,
  type TypedRow,
} from '../src/agents/declarationOfCapital/decisionSchema.js';
import { instancePaperFault } from '../src/agents/declarationOfCapital/catalog.js';
import type { GateCheck } from '../src/agents/shared/gateChecks.js';
import type { WaTemplateRow } from '../src/db/types.js';
import { checkOfRefusal } from '../src/agents/shared/checkFailure.js';

// openspec `code-gates`, "A failed code check of the planner stage is known by its id": every refusal these tests
// read came out of the real flow, so each must resolve to the check that wrote it.
const fromACheck = (text: string): string => {
  assert.notEqual(checkOfRefusal(text), null, `no check is noted for the refusal: ${text}`);
  return text;
};

// Every refusal text of the planner's schema rules (decisionSchema.ts, the
// paper rule of catalog.ts, the vehicle fact rule of vehicleDeclaration.ts),
// pinned in full (openspec `code-gates`, "Every code check is its own file"):
// the checks move to their own files, and no text may change on the way. Each
// case reaches its rule through the nearest exported function and compares the
// whole text. A case named "the first fault answers" breaks two rules at once
// and pins which one the model reads.

const PENSION = 'אישור יתרת קרן פנסיה ליום 31.12.2025 — קרן פנסיה';
const PENSION_NAMED = `${PENSION} — הראל`;
const REAL_ESTATE_PAPERS = 'purchase_contract, payments_appendix, tabu_extract, purchase_tax_assessment, cost_declaration, inheritance_order, builder_payments_report';
const FENCE_TEXT = 'contains the internal section code of the input — never repeat section borders or their code; write the text again without it';

const MSG_NO_CAR = 'אין לי רכב בכלל';
const MSG_FLAT = 'קניתי את הדירה ב-1,250,000 שקל';
const MSG_CAR = 'זו מאזדה 3 משנת 2019, מספר 12-345-67. שילמתי בערך 85 אלף';
const MSG_PENSION = 'הפנסיה שלי בהראל';

const resolvable = (id: string, typeKey: string | null, over: Partial<ResolvableRow> = {}): ResolvableRow => ({ id, status: 'unresolved', typeKey, multiInstance: true, ...over });
const typed = (id: string, typeKey: string | null, over: Partial<TypedRow> = {}): TypedRow => ({ id, name: id, status: 'pending', typeKey, multiInstance: true, ...over });

function intake(over: Partial<IntakeDecisionState> = {}): IntakeDecisionState {
  return {
    resolvable: [
      resolvable('doc-bank', 'bank_balance'),
      resolvable('doc-study', 'study_fund'),
      resolvable('doc-prior', 'prior_declaration', { multiInstance: false }),
      resolvable('doc-crypto', 'crypto', { status: 'not_required' }),
      resolvable('doc-re', 'real_estate'),
      resolvable('doc-vehicle', 'vehicle'),
      resolvable('doc-adhoc', null),
    ],
    typedRows: [
      typed('row-contract', 'real_estate', { status: 'approved', paperKey: 'purchase_contract' }),
      typed('row-appendix', 'real_estate', { paperKey: 'payments_appendix' }),
      typed('row-tabu', 'real_estate', { paperKey: 'tabu_extract' }),
      typed('row-cost', 'real_estate', { paperKey: 'cost_declaration' }),
      typed('row-cost-done', 'real_estate', { status: 'stated', paperKey: 'cost_declaration' }),
      typed('row-car', 'vehicle', { paperKey: 'vehicle_declaration' }),
      typed('row-car-approved', 'vehicle', { status: 'approved', paperKey: 'vehicle_declaration' }),
      typed('row-licence', 'vehicle', { paperKey: 'vehicle_license' }),
      typed('row-pension', 'pension_provident', { name: PENSION }),
      typed('row-pension-named', 'pension_provident', { name: PENSION_NAMED }),
      typed('row-pension-collected', 'pension_provident', { name: PENSION, status: 'collected' }),
      typed('row-bank', 'bank_balance', { name: 'אישור יתרות — בנק' }),
      typed('row-single', 'contents_insurance', { multiInstance: false }),
      typed('row-retired', 'real_estate', { status: 'retired', paperKey: 'tabu_extract' }),
      typed('row-adhoc', null),
    ],
    inboundTexts: new Map([
      ['msg-1', MSG_NO_CAR],
      ['msg-2', MSG_FLAT],
      ['msg-3', MSG_CAR],
      ['msg-4', MSG_PENSION],
    ]),
    approvedPropertyFiles: new Map([
      ['f-private', { documentId: 'row-contract', sellerKind: 'private' as const }],
      ['f-builder', { documentId: 'row-contract', sellerKind: 'builder' as const }],
      ['f-nokind', { documentId: 'row-contract', sellerKind: null }],
    ]),
    selfEvidentFiles: new Map([
      ['f-se', { typeKey: 'study_fund', institutionKey: 'phoenix', issuer: 'הפניקס פנסיה וגמל בע"מ', holders: ['מלמוד שי'], matched: 'client' as const, employer: null }],
    ]),
    allSettled: false,
    ...over,
  };
}

const ctxOf = (over: Partial<DecisionContext> = {}): DecisionContext => ({ windowOpen: true, templates: [], intake: intake(), ...over });
/** A client of an agent type with no intake state. */
const NO_INTAKE: DecisionContext = { windowOpen: true, templates: [] };

const NO_COST = { amount: 0, currency: '', message_id: '', quote: '' };
const NO_VEHICLE = { manufacturer: '', model: '', production_year: 0, license_plate: '', purchase_cost: 0, currency: '', message_id: '', quote: '' };
type RawInstance = NonNullable<NonNullable<DecisionResponse['resolved_documents']>[number]['instances']>[number];
const instance = (name: string, over: Partial<RawInstance> = {}): RawInstance => ({
  name,
  description: null,
  already_provided: false,
  file_ids: [],
  paper_key: '',
  stated_cost: NO_COST,
  stated_vehicle: NO_VEHICLE,
  ...over,
});

const rawOf = (parts: Partial<DecisionResponse> = {}): DecisionResponse => ({
  collected_document_ids: [],
  matched_files: [],
  resolved_documents: null,
  added_instances: null,
  retired_documents: null,
  stated_costs: [],
  stated_vehicles: [],
  ...parts,
});

/** The text a refused call is answered with; fails the test when the call was accepted. */
function refusal(run: () => unknown): string {
  try {
    run();
  } catch (err) {
    assert.ok(err instanceof Error);
    return fromACheck(err.message);
  }
  return assert.fail('the call was accepted');
}

/** One unit through `normalizeChanges`: the refusal text (null when accepted) and the checks the validators reported. */
function unit(parts: Partial<DecisionResponse>, ctx: DecisionContext = ctxOf()): { message: string | null; checks: GateCheck[] } {
  const checks: GateCheck[] = [];
  try {
    normalizeChanges(rawOf(parts), ctx, { changesBefore: false }, checks);
  } catch (err) {
    assert.ok(err instanceof Error);
    return { message: fromACheck(err.message), checks };
  }
  return { message: null, checks };
}
const refusalOf = (parts: Partial<DecisionResponse>, ctx: DecisionContext = ctxOf()): string | null => unit(parts, ctx).message;

const quote = (message_id: string, text: string) => ({ message_id, quote: text });
const Q_NO_CAR = quote('msg-1', 'אין לי רכב');
const Q_FLAT = quote('msg-2', 'קניתי את הדירה');
const Q_PENSION = quote('msg-4', MSG_PENSION);

describe('pinned texts: the message of a follow_up (normalizeFollowUpMessage)', () => {
  const template: WaTemplateRow = { id: 't1', content_sid: 'HX1', name: 'reopen_v1', body: 'שלום {{1}}', variable_count: 1, agent_type: null, purpose: 'reopen', created_at: new Date('2026-01-01T00:00:00Z') };
  const hidden: WaTemplateRow = { ...template, id: 't9', content_sid: 'HX9', name: 'intro_v3', purpose: 'intro' };
  const ctx: DecisionContext = {
    windowOpen: true,
    templates: [template],
    hiddenTemplates: [{ template: hidden, reason: 'the client already got a message' }],
    fenceToken: 'a1b2c3d4',
  };
  const closed: DecisionContext = { ...ctx, windowOpen: false };
  const text = (whatsapp_text: string | null) => ({ whatsapp_text, whatsapp_template: null });
  const pick = (template_id: string, variables: string[], whatsapp_text: string | null = null) => ({ whatsapp_text, whatsapp_template: { template_id, variables } });

  it('both fields filled', () => {
    assert.equal(
      refusal(() => normalizeFollowUpMessage(pick('HX1', ['דנה'], 'שלום'), ctx)),
      'the turn calls both send_whatsapp_text and send_whatsapp_template — a run sends exactly one WhatsApp message: call only one of the two',
    );
  });

  it('free text while the 24h window is closed', () => {
    assert.equal(refusal(() => normalizeFollowUpMessage(text('שלום'), closed)), 'send_whatsapp_text was called outside the 24h window, so a free text cannot be sent now — call send_whatsapp_template with an approved template instead');
  });

  it('the fence token in the text, and in a template variable', () => {
    assert.equal(refusal(() => normalizeFollowUpMessage(text('שלום [a1b2c3d4]'), ctx)), `the message ${FENCE_TEXT}`);
    assert.equal(refusal(() => normalizeFollowUpMessage(pick('HX1', ['a1b2c3d4']), ctx)), `a template variable ${FENCE_TEXT}`);
  });

  it('a template that is not usable for this client, and an unknown template', () => {
    assert.equal(
      refusal(() => normalizeFollowUpMessage(pick('HX9', ['דנה']), ctx)),
      'send_whatsapp_template: template intro_v3 (HX9) is not usable for this client: the client already got a message',
    );
    assert.equal(refusal(() => normalizeFollowUpMessage(pick('HX404', ['דנה']), ctx)), 'send_whatsapp_template: template_id HX404 is not a template of this client — use an id from the WHATSAPP TEMPLATES section');
    assert.equal(refusal(() => normalizeFollowUpMessage(pick('HX9', ['דנה']), { windowOpen: true, templates: [template] })), 'send_whatsapp_template: template_id HX9 is not a template of this client — use an id from the WHATSAPP TEMPLATES section');
  });

  it('the wrong number of template variables', () => {
    assert.equal(refusal(() => normalizeFollowUpMessage(pick('HX1', ['דנה', 'כהן']), ctx)), 'send_whatsapp_template: template HX1 expects 1 variables, got 2');
    assert.equal(refusal(() => normalizeFollowUpMessage(pick('HX1', []), ctx)), 'send_whatsapp_template: template HX1 expects 1 variables, got 0');
  });

  it('neither field filled (a blank text counts as none)', () => {
    assert.equal(
      refusal(() => normalizeFollowUpMessage(text(null), ctx)),
      'the message of the run is empty — call send_whatsapp_text with a non-empty text, or send_whatsapp_template with a template_id',
    );
    assert.equal(
      refusal(() => normalizeFollowUpMessage(text('  '), ctx)),
      'the message of the run is empty — call send_whatsapp_text with a non-empty text, or send_whatsapp_template with a template_id',
    );
  });

  it('the first fault answers: both fields before the window, the window before the fence token, the unknown template and the variable count before the fence token', () => {
    assert.equal(
      refusal(() => normalizeFollowUpMessage(pick('HX404', [], 'שלום a1b2c3d4'), closed)),
      'the turn calls both send_whatsapp_text and send_whatsapp_template — a run sends exactly one WhatsApp message: call only one of the two',
    );
    assert.equal(
      refusal(() => normalizeFollowUpMessage(text('שלום a1b2c3d4'), closed)),
      'send_whatsapp_text was called outside the 24h window, so a free text cannot be sent now — call send_whatsapp_template with an approved template instead',
    );
    assert.equal(refusal(() => normalizeFollowUpMessage(pick('HX404', ['a1b2c3d4', 'x']), ctx)), 'send_whatsapp_template: template_id HX404 is not a template of this client — use an id from the WHATSAPP TEMPLATES section');
    assert.equal(refusal(() => normalizeFollowUpMessage(pick('HX1', ['a1b2c3d4', 'x']), ctx)), 'send_whatsapp_template: template HX1 expects 1 variables, got 2');
  });
});

describe('pinned texts: document_fetch (validateDocumentFetch)', () => {
  const provider = (name: string, state: string, over: Partial<NonNullable<DecisionContext['documentFetch']>[number]> = {}) => ({
    provider: name,
    state,
    available: true,
    clientOnWhatsapp: true,
    documentKeys: ['pension_report', 'study_report'],
    ...over,
  });
  const ctx: DecisionContext = {
    windowOpen: true,
    templates: [],
    documentFetch: [
      provider('meitav', 'none'),
      provider('menora', 'delivered'),
      provider('harel', 'awaiting_otp'),
      provider('migdal', 'failed_details_mismatch'),
      provider('phoenix', 'agreed', { available: false, clientOnWhatsapp: false }),
      provider('altshuler', 'none', { clientOnWhatsapp: false, documentKeys: [] }),
    ],
  };
  const fetch = (action: 'client_agreed' | 'start_login' | 'cancel', providerId: string, documentKeys: string[] = []) => ({ action, provider: providerId, documentKeys });

  it('an action without a provider', () => {
    assert.equal(refusal(() => validateDocumentFetch(fetch('client_agreed', ''), ctx)), 'action "client_agreed" set without a provider');
  });

  it('a provider that is not offered to this client', () => {
    assert.equal(
      refusal(() => validateDocumentFetch(fetch('client_agreed', 'clal'), ctx)),
      'provider "clal" is not offered to this client (offered: meitav, menora, harel, migdal, phoenix, altshuler)',
    );
    assert.equal(refusal(() => validateDocumentFetch(fetch('client_agreed', 'clal'), NO_INTAKE)), 'provider "clal" is not offered to this client (offered: none)');
    assert.equal(
      refusal(() => validateDocumentFetch(fetch('client_agreed', 'clal'), { ...NO_INTAKE, documentFetch: [] })),
      'provider "clal" is not offered to this client (offered: none)',
    );
  });

  it('an action the state of the provider does not allow', () => {
    assert.equal(
      refusal(() => validateDocumentFetch(fetch('start_login', 'menora'), ctx)),
      'action "start_login" not allowed for provider "menora" in state "delivered" (allowed: none)',
    );
    assert.equal(
      refusal(() => validateDocumentFetch(fetch('start_login', 'harel'), ctx)),
      'action "start_login" not allowed for provider "harel" in state "awaiting_otp" (allowed: cancel)',
    );
    assert.equal(
      refusal(() => validateDocumentFetch(fetch('cancel', 'meitav'), ctx)),
      'action "cancel" not allowed for provider "meitav" in state "none" (allowed: client_agreed, start_login)',
    );
    assert.equal(
      refusal(() => validateDocumentFetch(fetch('start_login', 'migdal'), ctx)),
      'action "start_login" not allowed for provider "migdal" in state "failed_details_mismatch" (allowed: client_agreed)',
    );
    assert.equal(
      refusal(() => validateDocumentFetch(fetch('start_login', 'phoenix'), ctx)),
      'action "start_login" not allowed for provider "phoenix" in state "agreed" (allowed: cancel)',
    );
  });

  it('document keys that are not pending for the provider', () => {
    assert.equal(
      refusal(() => validateDocumentFetch(fetch('client_agreed', 'meitav', ['x_key', 'pension_report']), ctx)),
      'document_keys ["x_key"] are not pending for provider "meitav" (pending: pension_report, study_report)',
    );
    assert.equal(
      refusal(() => validateDocumentFetch(fetch('client_agreed', 'meitav', ['a', 'b']), ctx)),
      'document_keys ["a","b"] are not pending for provider "meitav" (pending: pension_report, study_report)',
    );
    assert.equal(
      refusal(() => validateDocumentFetch(fetch('client_agreed', 'altshuler', ['pension_report']), ctx)),
      'document_keys ["pension_report"] are not pending for provider "altshuler" (pending: none)',
    );
  });

  it('a tool with parameter names of its own reads them in every text', () => {
    const names = { action: 'step', provider: 'website', documentKeys: 'document_types' };
    assert.equal(refusal(() => validateDocumentFetch(fetch('client_agreed', ''), ctx, names)), 'step "client_agreed" set without a website');
    assert.equal(
      refusal(() => validateDocumentFetch(fetch('client_agreed', 'clal'), ctx, names)),
      'website "clal" is not offered to this client (offered: meitav, menora, harel, migdal, phoenix, altshuler)',
    );
    assert.equal(refusal(() => validateDocumentFetch(fetch('start_login', 'menora'), ctx, names)), 'step "start_login" not allowed for provider "menora" in state "delivered" (allowed: none)');
    assert.equal(
      refusal(() => validateDocumentFetch(fetch('client_agreed', 'meitav', ['x_key']), ctx, names)),
      'document_types ["x_key"] are not pending for provider "meitav" (pending: pension_report, study_report)',
    );
  });

  it('the first fault answers: the action before the document keys', () => {
    assert.equal(
      refusal(() => validateDocumentFetch(fetch('start_login', 'menora', ['x_key']), ctx)),
      'action "start_login" not allowed for provider "menora" in state "delivered" (allowed: none)',
    );
  });
});

describe('pinned texts: the client quote (validateEvidence)', () => {
  const texts = new Map([['msg-1', MSG_NO_CAR]]);

  it('no evidence, an unknown message, a quote that is not in the message', () => {
    assert.equal(refusal(() => validateEvidence(null, texts, 'the change')), 'the change needs a client quote and none was given — fill evidence_message_id and evidence_quote');
    assert.equal(refusal(() => validateEvidence(quote('msg-9', 'אין לי רכב'), texts, 'the change')), 'the change: evidence_message_id "msg-9" is not a stored inbound message of this client');
    assert.equal(refusal(() => validateEvidence(quote('msg-1', 'יש לי רכב'), texts, 'the change')), 'the change: evidence_quote is not contained verbatim in message msg-1');
    assert.equal(refusal(() => validateEvidence(quote('msg-1', '  '), texts, 'the change')), 'the change: evidence_quote is not contained verbatim in message msg-1');
  });

  it('the first fault answers: the unknown message before the quote', () => {
    assert.equal(refusal(() => validateEvidence(quote('msg-9', 'יש לי רכב'), texts, 'the change')), 'the change: evidence_message_id "msg-9" is not a stored inbound message of this client');
  });
});

describe('pinned texts: a file cited instead of a quote (validateProvenByFile)', () => {
  const state = intake();
  const row = (id: string): TypedRow => state.typedRows.find((r) => r.id === id)!;
  const open = (id: string): ResolvableRow => state.resolvable.find((r) => r.id === id)!;
  const made = (name: string, paperKey: string | null = null): ResolvedInstance => ({ name, description: null, alreadyProvided: false, fileIds: [], paperKey, statedCost: null, statedVehicle: null });

  it('a self-evident file: never a retirement, only its own type, exactly one instance', () => {
    assert.equal(
      refusal(() => validateProvenByFile('f-se', { kind: 'retire', row: row('row-appendix') }, state, 'retire_document of row-appendix')),
      'retire_document of row-appendix: the self-evident file f-se adds its own item; it proves nothing that retires a document — quote the client instead',
    );
    assert.equal(
      refusal(() => validateProvenByFile('f-se', { kind: 'resolve', row: open('doc-bank'), instances: [made('חשבון')] }, state, 'set_required (required) of doc-bank')),
      'set_required (required) of doc-bank: the self-evident file f-se is a study_fund document — it may only settle or add to the study_fund row, not to this bank_balance row',
    );
    assert.equal(
      refusal(() => validateProvenByFile('f-se', { kind: 'resolve', row: open('doc-adhoc'), instances: [made('מסמך')] }, state, 'set_required (required) of doc-adhoc')),
      'set_required (required) of doc-adhoc: the self-evident file f-se is a study_fund document — it may only settle or add to the study_fund row, not to this ad-hoc row',
    );
    assert.equal(
      refusal(() => validateProvenByFile('f-se', { kind: 'add', anchor: row('row-bank'), instances: [made('חשבון')] }, state, 'add_instance under row-bank')),
      'add_instance under row-bank: the self-evident file f-se is a study_fund document — it may only settle or add to the study_fund row, not to this bank_balance row',
    );
    assert.equal(
      refusal(() => validateProvenByFile('f-se', { kind: 'resolve', row: open('doc-study'), instances: [made('קרן א'), made('קרן ב')] }, state, 'set_required (required) of doc-study')),
      'set_required (required) of doc-study: the self-evident file f-se proves exactly one item — 2 instances were given; name one instance for the file',
    );
    assert.equal(
      refusal(() => validateProvenByFile('f-se', { kind: 'resolve', row: open('doc-study'), instances: [] }, state, 'set_required (required) of doc-study')),
      'set_required (required) of doc-study: the self-evident file f-se proves exactly one item — 0 instances were given; name one instance for the file',
    );
  });

  it('a file that is not self-evident settles no row', () => {
    assert.equal(
      refusal(() => validateProvenByFile('f-x', { kind: 'resolve', row: open('doc-bank'), instances: [made('חשבון')] }, state, 'set_required (required) of doc-bank')),
      'set_required (required) of doc-bank: proven_by_file_id "f-x" is not a self-evident file of this client (a report of a known institution in the client\'s or spouse\'s name, marked "self-evident" in its content analysis) — a file alone settles no row; ask the client and quote their words',
    );
    // An approved property paper is no self-evident file either: it settles no row.
    assert.equal(
      refusal(() => validateProvenByFile('f-private', { kind: 'resolve', row: open('doc-re'), instances: [made('חוזה', 'purchase_contract')] }, state, 'set_required (required) of doc-re')),
      'set_required (required) of doc-re: proven_by_file_id "f-private" is not a self-evident file of this client (a report of a known institution in the client\'s or spouse\'s name, marked "self-evident" in its content analysis) — a file alone settles no row; ask the client and quote their words',
    );
  });

  it('a file on a row that is not a property paper', () => {
    assert.equal(
      refusal(() => validateProvenByFile('f-x', { kind: 'retire', row: row('row-pension') }, state, 'retire_document of row-pension')),
      'retire_document of row-pension: proven_by_file_id "f-x" is not a self-evident file of this client (marked "self-evident" in its content analysis), and a file may otherwise stand as evidence only for a property\'s payments appendix — this row is not a property paper; ask the client and quote their words',
    );
    assert.equal(
      refusal(() => validateProvenByFile('f-private', { kind: 'add', anchor: row('row-bank'), instances: [made('חשבון')] }, state, 'add_instance under row-bank')),
      'add_instance under row-bank: proven_by_file_id "f-private" is not a self-evident file of this client (marked "self-evident" in its content analysis), and a file may otherwise stand as evidence only for a property\'s payments appendix — this row is not a property paper; ask the client and quote their words',
    );
  });

  it('a file that is not an approved property paper, and one that did not read the seller kind', () => {
    assert.equal(
      refusal(() => validateProvenByFile('f-x', { kind: 'retire', row: row('row-appendix') }, state, 'retire_document of row-appendix')),
      'retire_document of row-appendix: proven_by_file_id "f-x" is not an approved property paper of this client — only an APPROVED file may be cited; quote the client instead',
    );
    assert.equal(
      refusal(() => validateProvenByFile('f-x', { kind: 'retire', row: row('row-appendix') }, intake({ approvedPropertyFiles: undefined }), 'retire_document of row-appendix')),
      'retire_document of row-appendix: proven_by_file_id "f-x" is not an approved property paper of this client — only an APPROVED file may be cited; quote the client instead',
    );
    assert.equal(
      refusal(() => validateProvenByFile('f-nokind', { kind: 'retire', row: row('row-appendix') }, state, 'retire_document of row-appendix')),
      'retire_document of row-appendix: the approved file f-nokind did not read the seller kind, so it proves nothing about second hand or builder; quote the client instead',
    );
    assert.equal(
      refusal(() => validateProvenByFile('f-nokind', { kind: 'add', anchor: row('row-contract'), instances: [made('נספח', 'payments_appendix')] }, state, 'add_instance under row-contract')),
      'add_instance under row-contract: the approved file f-nokind did not read the seller kind, so it proves nothing about second hand or builder; quote the client instead',
    );
  });

  it('a retirement the approved file does not call for: a builder seller, a paper a private seller does not retire, a row with no paper', () => {
    assert.equal(
      refusal(() => validateProvenByFile('f-builder', { kind: 'retire', row: row('row-appendix') }, state, 'retire_document of row-appendix')),
      'retire_document of row-appendix: the approved file proves nothing that calls for retiring document row-appendix — a private seller retires only a payments appendix or a builder report',
    );
    assert.equal(
      refusal(() => validateProvenByFile('f-private', { kind: 'retire', row: row('row-tabu') }, state, 'retire_document of row-tabu')),
      'retire_document of row-tabu: the approved file proves nothing that calls for retiring document row-tabu — a private seller retires only a payments appendix or a builder report',
    );
    assert.equal(
      refusal(() => validateProvenByFile('f-private', { kind: 'retire', row: typed('row-nopaper', 'real_estate') }, state, 'retire_document of row-nopaper')),
      'retire_document of row-nopaper: the approved file proves nothing that calls for retiring document row-nopaper — a private seller retires only a payments appendix or a builder report',
    );
  });

  it('an addition the approved file does not call for: a private seller, an instance that is not the payments appendix', () => {
    assert.equal(
      refusal(() => validateProvenByFile('f-private', { kind: 'add', anchor: row('row-contract'), instances: [made('נספח', 'payments_appendix')] }, state, 'add_instance under row-contract')),
      'add_instance under row-contract: the approved file proves nothing that calls for these instances — a builder seller adds only the payments appendix',
    );
    assert.equal(
      refusal(() =>
        validateProvenByFile('f-builder', { kind: 'add', anchor: row('row-contract'), instances: [made('נספח', 'payments_appendix'), made('נסח', 'tabu_extract')] }, state, 'add_instance under row-contract'),
      ),
      'add_instance under row-contract: the approved file proves nothing that calls for these instances — a builder seller adds only the payments appendix',
    );
  });

  it('the first fault answers: the type of a self-evident file before its instance count, the row before the file, the file before the seller kind', () => {
    assert.equal(
      refusal(() => validateProvenByFile('f-se', { kind: 'resolve', row: open('doc-bank'), instances: [made('א'), made('ב')] }, state, 'set_required (required) of doc-bank')),
      'set_required (required) of doc-bank: the self-evident file f-se is a study_fund document — it may only settle or add to the study_fund row, not to this bank_balance row',
    );
    assert.equal(
      refusal(() => validateProvenByFile('f-x', { kind: 'retire', row: row('row-bank') }, state, 'retire_document of row-bank')),
      'retire_document of row-bank: proven_by_file_id "f-x" is not a self-evident file of this client (marked "self-evident" in its content analysis), and a file may otherwise stand as evidence only for a property\'s payments appendix — this row is not a property paper; ask the client and quote their words',
    );
    assert.equal(
      refusal(() => validateProvenByFile('f-nokind', { kind: 'retire', row: row('row-tabu') }, state, 'retire_document of row-tabu')),
      'retire_document of row-tabu: the approved file f-nokind did not read the seller kind, so it proves nothing about second hand or builder; quote the client instead',
    );
  });
});

describe('pinned texts: the paper of an instance (instancePaperFault)', () => {
  it('a paper on a type without papers, no paper on a type with papers, a paper of another type', () => {
    assert.equal(instancePaperFault('tabu_extract', 'bank_balance'), 'paper "tabu_extract" on a type without papers');
    assert.equal(instancePaperFault('tabu_extract', null), 'paper "tabu_extract" on a type without papers');
    assert.equal(instancePaperFault(null, 'real_estate'), `instance names no paper (one of: ${REAL_ESTATE_PAPERS})`);
    assert.equal(instancePaperFault('', 'vehicle'), 'instance names no paper (one of: vehicle_license, vehicle_purchase_document, vehicle_declaration)');
    assert.equal(instancePaperFault('vehicle_license', 'real_estate'), 'paper "vehicle_license" is not a paper of type "real_estate"');
    assert.equal(instancePaperFault('no_such_paper', 'vehicle'), 'paper "no_such_paper" is not a paper of type "vehicle"');
    assert.equal(instancePaperFault(null, 'bank_balance'), null);
    assert.equal(instancePaperFault('tabu_extract', 'real_estate'), null);
  });
});

describe('pinned texts: set_required (resolved_documents of normalizeChanges)', () => {
  const required = (document_id: string, instances: RawInstance[] | null, evidence: { message_id: string; quote: string } | null = Q_NO_CAR, proven_by_file_id?: string) => ({
    document_id,
    resolution: 'required' as const,
    instances,
    evidence,
    ...(proven_by_file_id === undefined ? {} : { proven_by_file_id }),
  });
  const notRequired = (document_id: string, evidence: { message_id: string; quote: string } | null = Q_NO_CAR, proven_by_file_id?: string) => ({
    document_id,
    resolution: 'not_required' as const,
    instances: null,
    evidence,
    ...(proven_by_file_id === undefined ? {} : { proven_by_file_id }),
  });

  it('an agent type with no intake', () => {
    assert.equal(refusalOf({ resolved_documents: [notRequired('doc-bank')] }, NO_INTAKE), 'set_required is not applicable to this agent: it has no document types to decide — do not call it');
  });

  it('the same row twice, a row that cannot be resolved, a row that is already not_required', () => {
    assert.equal(refusalOf({ resolved_documents: [notRequired('doc-bank'), notRequired('doc-bank')] }), 'set_required: two calls of this turn decide document doc-bank — send one call per document');
    assert.equal(refusalOf({ resolved_documents: [notRequired('row-tabu')] }), 'set_required: document row-tabu is not a row this tool can decide — it takes only an unresolved or not_required document type row of this client');
    assert.equal(refusalOf({ resolved_documents: [notRequired('doc-crypto')] }), 'set_required: document doc-crypto is already not_required — there is nothing to change');
  });

  it('not_required: a file instead of a quote, no evidence, an unknown message, a quote that is not in the message', () => {
    assert.equal(
      refusalOf({ resolved_documents: [notRequired('doc-bank', null, 'f-se')] }),
      "set_required (not_required) of doc-bank: a file never settles a row as not needed — quote the client's own words",
    );
    assert.equal(refusalOf({ resolved_documents: [notRequired('doc-bank', null)] }), 'set_required (not_required) of doc-bank needs a client quote and none was given — fill evidence_message_id and evidence_quote');
    assert.equal(refusalOf({ resolved_documents: [notRequired('doc-bank', null, '')] }), 'set_required (not_required) of doc-bank needs a client quote and none was given — fill evidence_message_id and evidence_quote');
    assert.equal(
      refusalOf({ resolved_documents: [notRequired('doc-bank', quote('msg-9', 'אין'))] }),
      'set_required (not_required) of doc-bank: evidence_message_id "msg-9" is not a stored inbound message of this client',
    );
    assert.equal(
      refusalOf({ resolved_documents: [notRequired('doc-bank', quote('msg-1', 'אין לי חשבון'))] }),
      'set_required (not_required) of doc-bank: evidence_quote is not contained verbatim in message msg-1',
    );
  });

  it('required: no instance, a name out of length, a second instance on a single-instance type, too many instances', () => {
    assert.equal(refusalOf({ resolved_documents: [required('doc-bank', null)] }), 'set_required (resolution required) for document doc-bank was NOT applied: a required row needs at least one concrete item. Send this call again, and in the same turn call add_instance once for each item with anchor_document_id = doc-bank');
    assert.equal(refusalOf({ resolved_documents: [required('doc-bank', [])] }), 'set_required (resolution required) for document doc-bank was NOT applied: a required row needs at least one concrete item. Send this call again, and in the same turn call add_instance once for each item with anchor_document_id = doc-bank');
    assert.equal(refusalOf({ resolved_documents: [required('doc-bank', [instance(' ')])] }), 'set_required (required) of doc-bank: every instance needs a name of 1-200 characters');
    assert.equal(refusalOf({ resolved_documents: [required('doc-bank', [instance('x'.repeat(201))])] }), 'set_required (required) of doc-bank: every instance needs a name of 1-200 characters');
    assert.equal(
      refusalOf({ resolved_documents: [required('doc-prior', [instance('א'), instance('ב')])] }),
      'set_required (required) of doc-prior: this document type allows a single instance only',
    );
    assert.equal(
      refusalOf({ resolved_documents: [required('doc-bank', Array.from({ length: 11 }, (_, i) => instance(`חשבון ${i}`)))] }),
      'set_required (required) of doc-bank: at most 10 instances',
    );
  });

  it('required: the three paper faults', () => {
    assert.equal(
      refusalOf({ resolved_documents: [required('doc-bank', [instance('אישור', { paper_key: 'tabu_extract' })])] }),
      'set_required (required) of doc-bank: paper "tabu_extract" on a type without papers',
    );
    assert.equal(
      refusalOf({ resolved_documents: [required('doc-re', [instance('חוזה')])] }),
      `set_required (required) of doc-re: instance names no paper (one of: ${REAL_ESTATE_PAPERS})`,
    );
    assert.equal(
      refusalOf({ resolved_documents: [required('doc-re', [instance('חוזה', { paper_key: 'vehicle_license' })])] }),
      'set_required (required) of doc-re: paper "vehicle_license" is not a paper of type "real_estate"',
    );
  });

  it('required: no evidence, an unknown message, a quote that is not in the message', () => {
    assert.equal(refusalOf({ resolved_documents: [required('doc-bank', [instance('חשבון')], null)] }), 'set_required (required) of doc-bank needs a client quote and none was given — fill evidence_message_id and evidence_quote');
    assert.equal(
      refusalOf({ resolved_documents: [required('doc-bank', [instance('חשבון')], quote('msg-9', 'יש'))] }),
      'set_required (required) of doc-bank: evidence_message_id "msg-9" is not a stored inbound message of this client',
    );
    assert.equal(
      refusalOf({ resolved_documents: [required('doc-bank', [instance('חשבון')], quote('msg-1', 'יש לי חשבון'))] }),
      'set_required (required) of doc-bank: evidence_quote is not contained verbatim in message msg-1',
    );
  });

  it('required on a file: not self-evident, of another type, more than one instance', () => {
    assert.equal(
      refusalOf({ resolved_documents: [required('doc-bank', [instance('חשבון')], null, 'f-x')] }),
      'set_required (required) of doc-bank: proven_by_file_id "f-x" is not a self-evident file of this client (a report of a known institution in the client\'s or spouse\'s name, marked "self-evident" in its content analysis) — a file alone settles no row; ask the client and quote their words',
    );
    assert.equal(
      refusalOf({ resolved_documents: [required('doc-bank', [instance('חשבון')], null, 'f-se')] }),
      'set_required (required) of doc-bank: the self-evident file f-se is a study_fund document — it may only settle or add to the study_fund row, not to this bank_balance row',
    );
    assert.equal(
      refusalOf({ resolved_documents: [required('doc-study', [instance('קרן א'), instance('קרן ב')], null, 'f-se')] }),
      'set_required (required) of doc-study: the self-evident file f-se proves exactly one item — 2 instances were given; name one instance for the file',
    );
  });

  it('the first fault answers', () => {
    // The second entry repeats the row and has no evidence: the repeat answers.
    assert.equal(refusalOf({ resolved_documents: [notRequired('doc-bank'), notRequired('doc-bank', null)] }), 'set_required: two calls of this turn decide document doc-bank — send one call per document');
    // Already not_required, and no evidence: the status answers.
    assert.equal(refusalOf({ resolved_documents: [notRequired('doc-crypto', null)] }), 'set_required: document doc-crypto is already not_required — there is nothing to change');
    // A blank name, two instances on a single-instance type, no evidence: the name answers.
    assert.equal(
      refusalOf({ resolved_documents: [required('doc-prior', [instance(' '), instance('ב')], null)] }),
      'set_required (required) of doc-prior: every instance needs a name of 1-200 characters',
    );
    // A paper fault, two instances on a single-instance type: the paper answers.
    assert.equal(
      refusalOf({ resolved_documents: [required('doc-prior', [instance('א', { paper_key: 'tabu_extract' }), instance('ב')], null)] }),
      'set_required (required) of doc-prior: paper "tabu_extract" on a type without papers',
    );
    // Two instances on a single-instance type, no evidence: the instance count answers.
    assert.equal(
      refusalOf({ resolved_documents: [required('doc-prior', [instance('א'), instance('ב')], null)] }),
      'set_required (required) of doc-prior: this document type allows a single instance only',
    );
  });
});

describe('pinned texts: add_instances (added_instances of normalizeChanges)', () => {
  const added = (anchor_document_id: string, instances: RawInstance[], evidence: { message_id: string; quote: string } | null = Q_FLAT, proven_by_file_id = '') => ({
    anchor_document_id,
    instances,
    evidence,
    proven_by_file_id,
  });
  const appendix = () => instance('נספח תשלומים', { paper_key: 'payments_appendix' });

  it('an agent type with no intake', () => {
    assert.equal(refusalOf({ added_instances: [added('row-contract', [appendix()])] }, NO_INTAKE), 'add_instance is not applicable to this agent: it has no document type rows to add an item under — do not call it');
  });

  it('the same anchor twice, an anchor that is not a resolved row, an anchor of a single-instance type', () => {
    assert.equal(
      refusalOf({ added_instances: [added('row-contract', [appendix()]), added('row-contract', [appendix()])] }),
      'add_instance: document row-contract is the anchor of two groups of items in this turn — send the items of one document together',
    );
    assert.equal(
      refusalOf({ added_instances: [added('doc-bank', [instance('חשבון')])] }),
      'add_instance: document doc-bank is not marked required yet, so nothing was added. In the same turn as these calls, also call set_required with document_id = doc-bank and resolution "required"',
    );
    assert.equal(refusalOf({ added_instances: [added('row-single', [instance('פוליסה')])] }), 'add_instance: the type of document row-single allows a single instance only — no item can be added under it');
  });

  it('the instance faults: none, a name out of length, the three paper faults, too many', () => {
    assert.equal(refusalOf({ added_instances: [added('row-contract', [])] }), 'add_instance under row-contract needs at least one item');
    assert.equal(refusalOf({ added_instances: [added('row-contract', [instance('')])] }), 'add_instance under row-contract: every instance needs a name of 1-200 characters');
    assert.equal(
      refusalOf({ added_instances: [added('row-bank', [instance('חשבון', { paper_key: 'tabu_extract' })])] }),
      'add_instance under row-bank: paper "tabu_extract" on a type without papers',
    );
    assert.equal(
      refusalOf({ added_instances: [added('row-contract', [instance('נספח')])] }),
      `add_instance under row-contract: instance names no paper (one of: ${REAL_ESTATE_PAPERS})`,
    );
    assert.equal(
      refusalOf({ added_instances: [added('row-contract', [instance('נספח', { paper_key: 'vehicle_license' })])] }),
      'add_instance under row-contract: paper "vehicle_license" is not a paper of type "real_estate"',
    );
    assert.equal(
      refusalOf({ added_instances: [added('row-bank', Array.from({ length: 11 }, (_, i) => instance(`חשבון ${i}`)))] }),
      'add_instance under row-bank: at most 10 instances',
    );
  });

  it('the evidence faults: none, an unknown message, a quote that is not in the message', () => {
    assert.equal(refusalOf({ added_instances: [added('row-contract', [appendix()], null)] }), 'add_instance under row-contract needs a client quote and none was given — fill evidence_message_id and evidence_quote');
    assert.equal(
      refusalOf({ added_instances: [added('row-contract', [appendix()], quote('msg-9', 'יש'))] }),
      'add_instance under row-contract: evidence_message_id "msg-9" is not a stored inbound message of this client',
    );
    assert.equal(
      refusalOf({ added_instances: [added('row-contract', [appendix()], quote('msg-2', 'קניתי מקבלן'))] }),
      'add_instance under row-contract: evidence_quote is not contained verbatim in message msg-2',
    );
  });

  it('on a file: a row that is no property paper, a file that is not approved, no seller kind, a private seller', () => {
    assert.equal(
      refusalOf({ added_instances: [added('row-bank', [instance('חשבון')], null, 'f-x')] }),
      'add_instance under row-bank: proven_by_file_id "f-x" is not a self-evident file of this client (marked "self-evident" in its content analysis), and a file may otherwise stand as evidence only for a property\'s payments appendix — this row is not a property paper; ask the client and quote their words',
    );
    assert.equal(
      refusalOf({ added_instances: [added('row-contract', [appendix()], null, 'f-x')] }),
      'add_instance under row-contract: proven_by_file_id "f-x" is not an approved property paper of this client — only an APPROVED file may be cited; quote the client instead',
    );
    assert.equal(
      refusalOf({ added_instances: [added('row-contract', [appendix()], null, 'f-nokind')] }),
      'add_instance under row-contract: the approved file f-nokind did not read the seller kind, so it proves nothing about second hand or builder; quote the client instead',
    );
    assert.equal(
      refusalOf({ added_instances: [added('row-contract', [appendix()], null, 'f-private')] }),
      'add_instance under row-contract: the approved file proves nothing that calls for these instances — a builder seller adds only the payments appendix',
    );
    assert.equal(
      refusalOf({ added_instances: [added('row-contract', [instance('נסח', { paper_key: 'tabu_extract' })], null, 'f-builder')] }),
      'add_instance under row-contract: the approved file proves nothing that calls for these instances — a builder seller adds only the payments appendix',
    );
    assert.equal(
      refusalOf({ added_instances: [added('row-bank', [instance('חשבון')], null, 'f-se')] }),
      'add_instance under row-bank: the self-evident file f-se is a study_fund document — it may only settle or add to the study_fund row, not to this bank_balance row',
    );
  });

  it('the first fault answers: the single-instance anchor before the instances, the instances before the evidence', () => {
    assert.equal(refusalOf({ added_instances: [added('row-single', [], null)] }), 'add_instance: the type of document row-single allows a single instance only — no item can be added under it');
    assert.equal(refusalOf({ added_instances: [added('row-contract', [instance('נספח')], null)] }), `add_instance under row-contract: instance names no paper (one of: ${REAL_ESTATE_PAPERS})`);
  });
});

describe('pinned texts: retire (retired_documents of normalizeChanges)', () => {
  const retire = (document_id: string, evidence: { message_id: string; quote: string } | null = Q_FLAT, proven_by_file_id = '') => ({ document_id, evidence, proven_by_file_id });

  it('an agent type with no intake', () => {
    assert.equal(refusalOf({ retired_documents: [retire('row-appendix')] }, NO_INTAKE), 'retire_document is not applicable to this agent: it has no list to remove a document from — do not call it');
  });

  it('the same row twice, a row that is not resolved, a row that is already retired', () => {
    assert.equal(refusalOf({ retired_documents: [retire('row-appendix'), retire('row-appendix')] }), 'retire_document: two calls of this turn remove document row-appendix — send one call per document');
    assert.equal(refusalOf({ retired_documents: [retire('doc-bank')] }), 'retire_document: document doc-bank is not an already-resolved catalog row of this client');
    assert.equal(refusalOf({ retired_documents: [retire('row-retired')] }), 'retire_document: document row-retired is already retired — there is nothing to remove');
  });

  it('the evidence faults: none, an unknown message, a quote that is not in the message', () => {
    assert.equal(refusalOf({ retired_documents: [retire('row-appendix', null)] }), 'retire_document of row-appendix needs a client quote and none was given — fill evidence_message_id and evidence_quote');
    assert.equal(
      refusalOf({ retired_documents: [retire('row-appendix', quote('msg-9', 'אין'))] }),
      'retire_document of row-appendix: evidence_message_id "msg-9" is not a stored inbound message of this client',
    );
    assert.equal(
      refusalOf({ retired_documents: [retire('row-appendix', quote('msg-2', 'אין לי נספח'))] }),
      'retire_document of row-appendix: evidence_quote is not contained verbatim in message msg-2',
    );
  });

  it('on a file: a self-evident file, a row that is no property paper, a file that is not approved, no seller kind, nothing that calls for it', () => {
    assert.equal(
      refusalOf({ retired_documents: [retire('row-appendix', null, 'f-se')] }),
      'retire_document of row-appendix: the self-evident file f-se adds its own item; it proves nothing that retires a document — quote the client instead',
    );
    assert.equal(
      refusalOf({ retired_documents: [retire('row-pension', null, 'f-private')] }),
      'retire_document of row-pension: proven_by_file_id "f-private" is not a self-evident file of this client (marked "self-evident" in its content analysis), and a file may otherwise stand as evidence only for a property\'s payments appendix — this row is not a property paper; ask the client and quote their words',
    );
    assert.equal(
      refusalOf({ retired_documents: [retire('row-appendix', null, 'f-x')] }),
      'retire_document of row-appendix: proven_by_file_id "f-x" is not an approved property paper of this client — only an APPROVED file may be cited; quote the client instead',
    );
    assert.equal(
      refusalOf({ retired_documents: [retire('row-appendix', null, 'f-nokind')] }),
      'retire_document of row-appendix: the approved file f-nokind did not read the seller kind, so it proves nothing about second hand or builder; quote the client instead',
    );
    assert.equal(
      refusalOf({ retired_documents: [retire('row-tabu', null, 'f-private')] }),
      'retire_document of row-tabu: the approved file proves nothing that calls for retiring document row-tabu — a private seller retires only a payments appendix or a builder report',
    );
    assert.equal(
      refusalOf({ retired_documents: [retire('row-appendix', null, 'f-builder')] }),
      'retire_document of row-appendix: the approved file proves nothing that calls for retiring document row-appendix — a private seller retires only a payments appendix or a builder report',
    );
  });

  it('the first fault answers: the retired row before the evidence', () => {
    assert.equal(refusalOf({ retired_documents: [retire('row-retired', null)] }), 'retire_document: document row-retired is already retired — there is nothing to remove');
  });
});

describe('pinned texts: state_cost (stated_costs of normalizeChanges, and stated_cost of a new instance)', () => {
  const EXPECTED = 'a pending cost-declaration item';
  const cost = (document_id: string, over: Partial<DecisionResponse['stated_costs'][number]> = {}) => ({
    document_id,
    amount: 1250000,
    currency: 'ILS',
    evidence: quote('msg-2', MSG_FLAT),
    ...over,
  });
  /** A set_required (required) of the property row with one instance that carries a stated cost. */
  const withInstanceCost = (name: string, paper_key: string, stated_cost: RawInstance['stated_cost'], document_id = 'doc-re') => ({
    resolved_documents: [{ document_id, resolution: 'required' as const, instances: [instance(name, { paper_key, stated_cost })], evidence: Q_FLAT }],
  });
  const FLAT_COST = { amount: 1250000, currency: 'ILS', message_id: 'msg-2', quote: MSG_FLAT };

  it('an agent type with no intake', () => {
    assert.equal(refusalOf({ stated_costs: [cost('row-cost')] }, NO_INTAKE), 'state_cost is not applicable to this agent: it records no purchase costs — do not call it');
  });

  it('the same item twice', () => {
    assert.equal(refusalOf({ stated_costs: [cost('row-cost'), cost('row-cost')] }), 'state_cost: two calls of this turn state a cost for document row-cost — send one call per document');
  });

  it('the item does not allow a stated cost: unknown, a vehicle declaration, another paper, no paper, not pending — text and check note', () => {
    const cases: [string, string, string][] = [
      ['nope', 'state_cost of nope: document nope is not an already-resolved catalog row of this client', 'unknown document'],
      [
        'row-car',
        "state_cost of row-car: document row-car is the client's vehicle declaration — a vehicle is stated with state_vehicle, not state_cost",
        'paper vehicle_declaration, status pending',
      ],
      [
        'row-tabu',
        'state_cost of row-tabu: document row-tabu is not a cost declaration (paper tabu_extract) — only a cost declaration may be stated in the chat; every other item needs the document itself',
        'paper tabu_extract, status pending',
      ],
      [
        'row-pension',
        'state_cost of row-pension: document row-pension is not a cost declaration (paper none) — only a cost declaration may be stated in the chat; every other item needs the document itself',
        'paper none, status pending',
      ],
      [
        'row-cost-done',
        'state_cost of row-cost-done: document row-cost-done is stated, not pending — a stated cost closes an awaited item only',
        'paper cost_declaration, status stated',
      ],
    ];
    for (const [id, text, observed] of cases) {
      const { message, checks } = unit({ stated_costs: [cost(id)] });
      assert.equal(message, text);
      assert.deepEqual(checks, [{ key: 'stated_cost_item_allows', passed: false, note: text, observed, expected: EXPECTED }]);
    }
  });

  it('the evidence faults: an unknown message, a quote that is not in the message', () => {
    assert.equal(
      refusalOf({ stated_costs: [cost('row-cost', { evidence: quote('msg-9', MSG_FLAT) })] }),
      'state_cost of row-cost: evidence_message_id "msg-9" is not a stored inbound message of this client',
    );
    assert.equal(
      refusalOf({ stated_costs: [cost('row-cost', { evidence: quote('msg-2', 'עלה מיליון') })] }),
      'state_cost of row-cost: evidence_quote is not contained verbatim in message msg-2',
    );
  });

  it('a currency that is not a three-letter code', () => {
    assert.equal(refusalOf({ stated_costs: [cost('row-cost', { currency: 'shekel' })] }), 'state_cost of row-cost: currency must be a three-letter code (ILS, USD, EUR), got "shekel"');
    assert.equal(refusalOf({ stated_costs: [cost('row-cost', { currency: '' })] }), 'state_cost of row-cost: currency must be a three-letter code (ILS, USD, EUR), got ""');
  });

  it('the amount is not in the quote, or is not above zero — text and check note', () => {
    const allows = { key: 'stated_cost_item_allows', passed: true, note: null, observed: 'paper cost_declaration, status pending', expected: EXPECTED };
    const missing = 'state_cost of row-cost: the amount 900000 is not written in the quote as a number — if the client wrote it in words, ask for the price in digits';
    const a = unit({ stated_costs: [cost('row-cost', { amount: 900000 })] });
    assert.equal(a.message, missing);
    assert.deepEqual(a.checks, [allows, { key: 'stated_cost_amount_in_quote', passed: false, note: missing, observed: MSG_FLAT, expected: '900000' }]);

    const zero = 'state_cost of row-cost: the amount must be greater than 0';
    const b = unit({ stated_costs: [cost('row-cost', { amount: 0 })] });
    assert.equal(b.message, zero);
    assert.deepEqual(b.checks, [allows, { key: 'stated_cost_amount_in_quote', passed: false, note: zero, observed: MSG_FLAT, expected: '0' }]);
    assert.equal(refusalOf({ stated_costs: [cost('row-cost', { amount: -5 })] }), zero);
  });

  it('an accepted cost reports both checks as passed', () => {
    assert.deepEqual(unit({ stated_costs: [cost('row-cost')] }), {
      message: null,
      checks: [
        { key: 'stated_cost_item_allows', passed: true, note: null, observed: 'paper cost_declaration, status pending', expected: EXPECTED },
        { key: 'stated_cost_amount_in_quote', passed: true, note: null, observed: MSG_FLAT, expected: '1250000' },
      ],
    });
  });

  it('a cost on a new instance: the paper is a vehicle declaration, another paper, no paper — text and check note', () => {
    const car = "state_cost of the new instance \"רכב\": paper vehicle_declaration is the client's vehicle declaration — a vehicle is stated with state_vehicle, not state_cost";
    const a = unit(withInstanceCost(' רכב ', 'vehicle_declaration', FLAT_COST, 'doc-vehicle'));
    assert.equal(a.message, car);
    assert.deepEqual(a.checks, [{ key: 'stated_cost_item_allows', passed: false, note: car, observed: 'new instance, paper vehicle_declaration', expected: EXPECTED }]);

    const contract = 'state_cost of the new instance "חוזה": paper purchase_contract is not a cost declaration — only a cost declaration may be stated in the chat';
    const b = unit(withInstanceCost('חוזה', 'purchase_contract', FLAT_COST));
    assert.equal(b.message, contract);
    assert.deepEqual(b.checks, [{ key: 'stated_cost_item_allows', passed: false, note: contract, observed: 'new instance, paper purchase_contract', expected: EXPECTED }]);

    const none = 'state_cost of the new instance "חשבון": paper none is not a cost declaration — only a cost declaration may be stated in the chat';
    const c = unit(withInstanceCost('חשבון', '', FLAT_COST, 'doc-bank'));
    assert.equal(c.message, none);
    assert.deepEqual(c.checks, [{ key: 'stated_cost_item_allows', passed: false, note: none, observed: 'new instance, paper none', expected: EXPECTED }]);
  });

  it('a cost on a new instance: the evidence, the currency and the amount faults', () => {
    assert.equal(
      refusalOf(withInstanceCost('הצהרת עלות', 'cost_declaration', { ...FLAT_COST, message_id: '' })),
      'state_cost of the new instance "הצהרת עלות": evidence_message_id "" is not a stored inbound message of this client',
    );
    assert.equal(
      refusalOf(withInstanceCost('הצהרת עלות', 'cost_declaration', { ...FLAT_COST, quote: 'עלה מיליון' })),
      'state_cost of the new instance "הצהרת עלות": evidence_quote is not contained verbatim in message msg-2',
    );
    // The currency of an instance is trimmed and upper-cased before the rule reads it.
    assert.equal(
      refusalOf(withInstanceCost('הצהרת עלות', 'cost_declaration', { ...FLAT_COST, currency: ' shekel ' })),
      'state_cost of the new instance "הצהרת עלות": currency must be a three-letter code (ILS, USD, EUR), got "SHEKEL"',
    );
    const missing = 'state_cost of the new instance "הצהרת עלות": the amount 900000 is not written in the quote as a number — if the client wrote it in words, ask for the price in digits';
    const a = unit(withInstanceCost('הצהרת עלות', 'cost_declaration', { ...FLAT_COST, amount: 900000 }));
    assert.equal(a.message, missing);
    assert.deepEqual(a.checks, [
      { key: 'stated_cost_item_allows', passed: true, note: null, observed: 'new instance, paper cost_declaration', expected: EXPECTED },
      { key: 'stated_cost_amount_in_quote', passed: false, note: missing, observed: MSG_FLAT, expected: '900000' },
    ]);
    assert.equal(
      refusalOf(withInstanceCost('הצהרת עלות', 'cost_declaration', { ...FLAT_COST, amount: -5 })),
      'state_cost of the new instance "הצהרת עלות": the amount must be greater than 0',
    );
  });

  it('the first fault answers: the item before the evidence, the evidence before the currency, the currency before the amount, an existing item before a new instance', () => {
    assert.equal(
      refusalOf({ stated_costs: [cost('row-car', { amount: 900000, currency: 'shekel', evidence: quote('msg-9', 'x') })] }),
      "state_cost of row-car: document row-car is the client's vehicle declaration — a vehicle is stated with state_vehicle, not state_cost",
    );
    assert.equal(
      refusalOf({ stated_costs: [cost('row-cost', { amount: 900000, currency: 'shekel', evidence: quote('msg-9', 'x') })] }),
      'state_cost of row-cost: evidence_message_id "msg-9" is not a stored inbound message of this client',
    );
    assert.equal(
      refusalOf({ stated_costs: [cost('row-cost', { amount: 900000, currency: 'shekel' })] }),
      'state_cost of row-cost: currency must be a three-letter code (ILS, USD, EUR), got "shekel"',
    );
    assert.equal(
      refusalOf({ ...withInstanceCost('חוזה', 'purchase_contract', FLAT_COST), stated_costs: [cost('row-cost', { amount: 900000 })] }),
      'state_cost of row-cost: the amount 900000 is not written in the quote as a number — if the client wrote it in words, ask for the price in digits',
    );
  });
});

describe('pinned texts: state_vehicle (stated_vehicles of normalizeChanges, and stated_vehicle of a new instance)', () => {
  const EXPECTED = 'a pending or stated vehicle declaration item';
  const ALLOWS = { key: 'stated_vehicle_item_allows', passed: true, note: null, observed: 'paper vehicle_declaration, status pending', expected: EXPECTED };
  const vehicle = (document_id: string, over: Partial<DecisionResponse['stated_vehicles'][number]> = {}) => ({
    document_id,
    manufacturer: '',
    model: '',
    production_year: 0,
    license_plate: '',
    purchase_cost: 0,
    currency: '',
    evidence: quote('msg-3', MSG_CAR),
    ...over,
  });
  const withInstanceVehicle = (name: string, paper_key: string, stated_vehicle: Partial<RawInstance['stated_vehicle']>) => ({
    resolved_documents: [
      {
        document_id: 'doc-vehicle',
        resolution: 'required' as const,
        instances: [instance(name, { paper_key, stated_vehicle: { ...NO_VEHICLE, message_id: 'msg-3', quote: MSG_CAR, ...stated_vehicle } })],
        evidence: quote('msg-3', 'זו מאזדה 3'),
      },
    ],
  });
  const missingText = (what: string, label: string, key: string) =>
    `${what}: the ${label} (${key}) is not written in the quote — copy the fact as the client wrote it, or ask the client to write it plainly`;

  it('an agent type with no intake', () => {
    assert.equal(refusalOf({ stated_vehicles: [vehicle('row-car', { manufacturer: 'מאזדה' })] }, NO_INTAKE), 'state_vehicle is not applicable to this agent: it records no vehicle details — do not call it');
  });

  it('the same item twice', () => {
    assert.equal(
      refusalOf({ stated_vehicles: [vehicle('row-car', { manufacturer: 'מאזדה' }), vehicle('row-car', { model: '3' })] }),
      'state_vehicle: two calls of this turn state vehicle details for document row-car — put all the details in one call',
    );
  });

  it('the item does not allow a vehicle statement: unknown, a cost declaration, another paper, no paper, a settled item — text and check note', () => {
    const cases: [string, string, string][] = [
      ['nope', 'state_vehicle of nope: document nope is not an already-resolved catalog row of this client', 'unknown document'],
      [
        'row-cost',
        'state_vehicle of row-cost: document row-cost is a property cost declaration — state it with state_cost, not state_vehicle',
        'paper cost_declaration, status pending',
      ],
      [
        'row-licence',
        "state_vehicle of row-licence: document row-licence is not the client's vehicle declaration (paper vehicle_license) — only a vehicle declaration may be stated with state_vehicle; every other item needs the document itself",
        'paper vehicle_license, status pending',
      ],
      [
        'row-pension',
        "state_vehicle of row-pension: document row-pension is not the client's vehicle declaration (paper none) — only a vehicle declaration may be stated with state_vehicle; every other item needs the document itself",
        'paper none, status pending',
      ],
      [
        'row-car-approved',
        'state_vehicle of row-car-approved: document row-car-approved is approved — a vehicle statement fills an awaited or already stated declaration only',
        'paper vehicle_declaration, status approved',
      ],
    ];
    for (const [id, text, observed] of cases) {
      const { message, checks } = unit({ stated_vehicles: [vehicle(id, { manufacturer: 'מאזדה' })] });
      assert.equal(message, text);
      assert.deepEqual(checks, [{ key: 'stated_vehicle_item_allows', passed: false, note: text, observed, expected: EXPECTED }]);
    }
  });

  it('the evidence faults: an unknown message, a quote that is not in the message', () => {
    assert.equal(
      refusalOf({ stated_vehicles: [vehicle('row-car', { manufacturer: 'מאזדה', evidence: quote('msg-9', MSG_CAR) })] }),
      'state_vehicle of row-car: evidence_message_id "msg-9" is not a stored inbound message of this client',
    );
    assert.equal(
      refusalOf({ stated_vehicles: [vehicle('row-car', { manufacturer: 'מאזדה', evidence: quote('msg-3', 'יש לי מאזדה') })] }),
      'state_vehicle of row-car: evidence_quote is not contained verbatim in message msg-3',
    );
  });

  it('a year that is not a four-digit year, a cost that is not above zero, a currency that is not a code', () => {
    assert.equal(refusalOf({ stated_vehicles: [vehicle('row-car', { production_year: 19 })] }), 'state_vehicle of row-car: production_year must be a four-digit year, got 19');
    assert.equal(refusalOf({ stated_vehicles: [vehicle('row-car', { production_year: 2019.5 })] }), 'state_vehicle of row-car: production_year must be a four-digit year, got 2019.5');
    assert.equal(refusalOf({ stated_vehicles: [vehicle('row-car', { production_year: 2101 })] }), 'state_vehicle of row-car: production_year must be a four-digit year, got 2101');
    assert.equal(refusalOf({ stated_vehicles: [vehicle('row-car', { purchase_cost: -1 })] }), 'state_vehicle of row-car: purchase_cost must be greater than 0');
    // The currency of a vehicle statement is trimmed and upper-cased before the rule reads it.
    assert.equal(
      refusalOf({ stated_vehicles: [vehicle('row-car', { purchase_cost: 85000, currency: 'shekel' })] }),
      'state_vehicle of row-car: currency must be a three-letter code (ILS, USD, EUR), got "SHEKEL"',
    );
  });

  it('each fact that is not written in the quote — text and check note', () => {
    const what = 'state_vehicle of row-car';
    const cases: [Partial<DecisionResponse['stated_vehicles'][number]>, string, string][] = [
      [{ manufacturer: 'טויוטה' }, missingText(what, 'תוצר', 'manufacturer'), 'תוצר'],
      [{ manufacturer: 'מאזדה', model: 'קורולה' }, missingText(what, 'דגם', 'model'), 'תוצר, דגם'],
      [{ production_year: 2018 }, missingText(what, 'שנת ייצור', 'production_year'), 'שנת ייצור'],
      [{ license_plate: '76-543-21' }, missingText(what, 'מספר רישוי', 'license_plate'), 'מספר רישוי'],
      [{ purchase_cost: 90000 }, missingText(what, 'עלות הרכישה', 'purchase_cost'), 'עלות הרכישה'],
    ];
    for (const [facts, text, labels] of cases) {
      const { message, checks } = unit({ stated_vehicles: [vehicle('row-car', facts)] });
      assert.equal(message, text);
      assert.deepEqual(checks, [ALLOWS, { key: 'stated_vehicle_facts_in_quote', passed: false, note: text, observed: MSG_CAR, expected: labels }]);
    }
    assert.equal(
      missingText(what, 'תוצר', 'manufacturer'),
      'state_vehicle of row-car: the תוצר (manufacturer) is not written in the quote — copy the fact as the client wrote it, or ask the client to write it plainly',
    );
  });

  it('accepted statements report both checks as passed: every fact, and no fact at all', () => {
    assert.deepEqual(
      unit({ stated_vehicles: [vehicle('row-car', { manufacturer: 'מאזדה', model: '3', production_year: 2019, license_plate: '12-345-67', purchase_cost: 85000, currency: 'ils' })] }),
      {
        message: null,
        checks: [ALLOWS, { key: 'stated_vehicle_facts_in_quote', passed: true, note: null, observed: MSG_CAR, expected: 'תוצר, דגם, שנת ייצור, מספר רישוי, עלות הרכישה' }],
      },
    );
    assert.deepEqual(unit({ stated_vehicles: [vehicle('row-car', { evidence: quote('msg-1', MSG_NO_CAR) })] }), {
      message: null,
      checks: [ALLOWS, { key: 'stated_vehicle_facts_in_quote', passed: true, note: null, observed: MSG_NO_CAR, expected: 'none (the client knows nothing more)' }],
    });
  });

  it('facts on a new instance: the paper is not the vehicle declaration — text and check note', () => {
    const licence = 'state_vehicle of the new instance "רכב": paper vehicle_license is not the client\'s vehicle declaration — only a vehicle_declaration instance may carry vehicle facts';
    const a = unit(withInstanceVehicle(' רכב ', 'vehicle_license', { manufacturer: 'מאזדה' }));
    assert.equal(a.message, licence);
    assert.deepEqual(a.checks, [{ key: 'stated_vehicle_item_allows', passed: false, note: licence, observed: 'new instance, paper vehicle_license', expected: EXPECTED }]);

    const none = 'state_vehicle of the new instance "חשבון": paper none is not the client\'s vehicle declaration — only a vehicle_declaration instance may carry vehicle facts';
    const b = unit({
      resolved_documents: [
        {
          document_id: 'doc-bank',
          resolution: 'required' as const,
          instances: [instance('חשבון', { stated_vehicle: { ...NO_VEHICLE, manufacturer: 'מאזדה', message_id: 'msg-3', quote: MSG_CAR } })],
          evidence: Q_FLAT,
        },
      ],
    });
    assert.equal(b.message, none);
    assert.deepEqual(b.checks, [{ key: 'stated_vehicle_item_allows', passed: false, note: none, observed: 'new instance, paper none', expected: EXPECTED }]);
  });

  it('facts on a new instance: the evidence, the year, the cost, the currency and the missing fact', () => {
    const what = 'state_vehicle of the new instance "הצהרה על הרכב"';
    const on = (stated_vehicle: Partial<RawInstance['stated_vehicle']>) => withInstanceVehicle('הצהרה על הרכב', 'vehicle_declaration', stated_vehicle);
    assert.equal(refusalOf(on({ manufacturer: 'מאזדה', message_id: 'msg-9' })), `${what}: evidence_message_id "msg-9" is not a stored inbound message of this client`);
    assert.equal(refusalOf(on({ manufacturer: 'מאזדה', quote: 'יש לי מאזדה' })), `${what}: evidence_quote is not contained verbatim in message msg-3`);
    assert.equal(refusalOf(on({ production_year: 19 })), `${what}: production_year must be a four-digit year, got 19`);
    assert.equal(refusalOf(on({ purchase_cost: -1 })), `${what}: purchase_cost must be greater than 0`);
    assert.equal(refusalOf(on({ purchase_cost: 85000, currency: 'shekel' })), `${what}: currency must be a three-letter code (ILS, USD, EUR), got "SHEKEL"`);
    const missing = 'state_vehicle of the new instance "הצהרה על הרכב": the תוצר (manufacturer) is not written in the quote — copy the fact as the client wrote it, or ask the client to write it plainly';
    const a = unit(on({ manufacturer: 'טויוטה' }));
    assert.equal(a.message, missing);
    assert.deepEqual(a.checks, [
      { key: 'stated_vehicle_item_allows', passed: true, note: null, observed: 'new instance, paper vehicle_declaration', expected: EXPECTED },
      { key: 'stated_vehicle_facts_in_quote', passed: false, note: missing, observed: MSG_CAR, expected: 'תוצר' },
    ]);
    assert.equal(what, 'state_vehicle of the new instance "הצהרה על הרכב"');
  });

  it('the first fault answers: the item before the evidence, the evidence before the year, the year before the cost, the cost before the facts, the first missing fact', () => {
    assert.equal(
      refusalOf({ stated_vehicles: [vehicle('row-car-approved', { production_year: 19, evidence: quote('msg-9', 'x') })] }),
      'state_vehicle of row-car-approved: document row-car-approved is approved — a vehicle statement fills an awaited or already stated declaration only',
    );
    assert.equal(
      refusalOf({ stated_vehicles: [vehicle('row-car', { production_year: 19, evidence: quote('msg-9', 'x') })] }),
      'state_vehicle of row-car: evidence_message_id "msg-9" is not a stored inbound message of this client',
    );
    assert.equal(
      refusalOf({ stated_vehicles: [vehicle('row-car', { manufacturer: 'טויוטה', production_year: 19, purchase_cost: -1 })] }),
      'state_vehicle of row-car: production_year must be a four-digit year, got 19',
    );
    assert.equal(
      refusalOf({ stated_vehicles: [vehicle('row-car', { manufacturer: 'טויוטה', purchase_cost: -1 })] }),
      'state_vehicle of row-car: purchase_cost must be greater than 0',
    );
    assert.equal(
      refusalOf({ stated_vehicles: [vehicle('row-car', { manufacturer: 'טויוטה', production_year: 2018, purchase_cost: 90000 })] }),
      'state_vehicle of row-car: the תוצר (manufacturer) is not written in the quote — copy the fact as the client wrote it, or ask the client to write it plainly',
    );
  });
});

describe('pinned texts: the order of the rules inside one unit (normalizeChanges)', () => {
  it('a resolution fault answers before an addition, an addition before a retirement, a retirement before a stated cost, a stated cost before a vehicle statement', () => {
    const badResolution = { resolved_documents: [{ document_id: 'nope', resolution: 'not_required' as const, instances: null, evidence: Q_NO_CAR }] };
    const badAddition = { added_instances: [{ anchor_document_id: 'nope', instances: [instance('א')], evidence: Q_FLAT, proven_by_file_id: '' }] };
    const badRetirement = { retired_documents: [{ document_id: 'nope', evidence: Q_FLAT, proven_by_file_id: '' }] };
    const badCost = { stated_costs: [{ document_id: 'nope', amount: 1, currency: 'ILS', evidence: Q_FLAT }] };
    const badVehicle = {
      stated_vehicles: [{ document_id: 'nope', manufacturer: 'מאזדה', model: '', production_year: 0, license_plate: '', purchase_cost: 0, currency: '', evidence: quote('msg-3', MSG_CAR) }],
    };
    assert.equal(
      refusalOf({ ...badResolution, ...badAddition, ...badRetirement, ...badCost, ...badVehicle }),
      'set_required: document nope is not a row this tool can decide — it takes only an unresolved or not_required document type row of this client',
    );
    assert.equal(
      refusalOf({ ...badAddition, ...badRetirement, ...badCost, ...badVehicle }),
      'add_instance: document nope is not a catalog row of the list of this client — anchor_document_id must be the id of a row of the list that has a document type',
    );
    assert.equal(refusalOf({ ...badRetirement, ...badCost, ...badVehicle }), 'retire_document: document nope is not an already-resolved catalog row of this client');
    assert.equal(refusalOf({ ...badCost, ...badVehicle }), 'state_cost of nope: document nope is not an already-resolved catalog row of this client');
    assert.equal(refusalOf({ ...badVehicle }), 'state_vehicle of nope: document nope is not an already-resolved catalog row of this client');
  });
});

describe('pinned texts: set_company (validateSetCompany)', () => {
  const EXPECTED = 'a pending institution-bound row that names no company';
  const ALLOWS = { key: 'set_company_row_allows', passed: true, note: null, observed: `"${PENSION}", status pending`, expected: EXPECTED };
  function setCompany(
    documentId: string,
    company: string,
    evidence: { message_id: string; quote: string } | null = Q_PENSION,
    tool?: string,
    ctx: DecisionContext = ctxOf(),
  ): { message: string | null; checks: GateCheck[] } {
    const checks: GateCheck[] = [];
    try {
      validateSetCompany({ documentId, company, evidence, ...(tool === undefined ? {} : { tool }) }, ctx, checks);
    } catch (err) {
      assert.ok(err instanceof Error);
      return { message: err.message, checks };
    }
    return { message: null, checks };
  }

  it('an agent type with no intake', () => {
    assert.deepEqual(setCompany('row-pension', 'הראל', Q_PENSION, undefined, NO_INTAKE), { message: 'set_company is not applicable to this agent', checks: [] });
    assert.equal(setCompany('row-pension', 'הראל', Q_PENSION, 'set_managing_company_of_document', NO_INTAKE).message, 'set_managing_company_of_document is not applicable to this agent');
  });

  it('the row does not allow a company: unknown, not pending, not institution-bound, an ad-hoc row, already named — text and check note', () => {
    const cases: [string, string, string][] = [
      ['nope', 'set_company of nope: document nope is not an already-resolved catalog row of this client', 'unknown document'],
      [
        'row-pension-collected',
        'set_company of row-pension-collected: document row-pension-collected is collected — only a pending row can take a company',
        `"${PENSION}", status collected`,
      ],
      [
        'row-tabu',
        'set_company of row-tabu: document row-tabu is a real_estate row — only a bank, fund or policy row (an institution-bound type) names a company',
        '"row-tabu", status pending',
      ],
      [
        'row-adhoc',
        'set_company of row-adhoc: document row-adhoc is a ad-hoc row — only a bank, fund or policy row (an institution-bound type) names a company',
        '"row-adhoc", status pending',
      ],
      [
        'row-pension-named',
        'set_company of row-pension-named: document row-pension-named already names a company ("אישור יתרת קרן פנסיה ליום 31.12.2025 — קרן פנסיה — הראל") — set_company only fills a row whose line says the company is unknown',
        `"${PENSION_NAMED}", status pending`,
      ],
    ];
    for (const [id, text, observed] of cases) {
      assert.deepEqual(setCompany(id, 'הראל'), { message: text, checks: [{ key: 'set_company_row_allows', passed: false, note: text, observed, expected: EXPECTED }] });
    }
  });

  it('a tool with a name of its own reads it in every text', () => {
    const tool = 'set_managing_company_of_document';
    assert.equal(setCompany('nope', 'הראל', Q_PENSION, tool).message, 'set_managing_company_of_document of nope: document nope is not an already-resolved catalog row of this client');
    assert.equal(
      setCompany('row-pension-named', 'הראל', Q_PENSION, tool).message,
      'set_managing_company_of_document of row-pension-named: document row-pension-named already names a company ("אישור יתרת קרן פנסיה ליום 31.12.2025 — קרן פנסיה — הראל") — set_managing_company_of_document only fills a row whose line says the company is unknown',
    );
    assert.equal(setCompany('row-pension', 'הראל', null, tool).message, 'set_managing_company_of_document of row-pension needs a client quote and none was given — fill evidence_message_id and evidence_quote');
    assert.equal(
      setCompany('row-pension', 'מגדל', Q_PENSION, tool).message,
      'set_managing_company_of_document of row-pension: the company "מגדל" is not written in the quote — quote the client\'s words that name it',
    );
    assert.equal(
      setCompany('row-pension', ' ', Q_PENSION, tool).message,
      'set_managing_company_of_document of row-pension: the company is empty — give the company as the client named it',
    );
  });

  it('the evidence faults: none, an unknown message, a quote that is not in the message', () => {
    assert.deepEqual(setCompany('row-pension', 'הראל', null), { message: 'set_company of row-pension needs a client quote and none was given — fill evidence_message_id and evidence_quote', checks: [ALLOWS] });
    assert.equal(
      setCompany('row-pension', 'הראל', quote('msg-9', MSG_PENSION)).message,
      'set_company of row-pension: evidence_message_id "msg-9" is not a stored inbound message of this client',
    );
    assert.equal(setCompany('row-pension', 'הראל', quote('msg-4', 'הפנסיה במגדל')).message, 'set_company of row-pension: evidence_quote is not contained verbatim in message msg-4');
  });

  it('the company is not written in the quote, or is empty — text and check note', () => {
    const missing = 'set_company of row-pension: the company "מגדל" is not written in the quote — quote the client\'s words that name it';
    assert.deepEqual(setCompany('row-pension', ' מגדל '), {
      message: missing,
      checks: [ALLOWS, { key: 'set_company_in_quote', passed: false, note: missing, observed: MSG_PENSION, expected: 'מגדל' }],
    });
    const empty = 'set_company of row-pension: the company is empty — give the company as the client named it';
    assert.deepEqual(setCompany('row-pension', '  '), {
      message: empty,
      checks: [ALLOWS, { key: 'set_company_in_quote', passed: false, note: empty, observed: MSG_PENSION, expected: null }],
    });
  });

  it('an accepted call reports the three checks; set_company_recognised never fails and shows what the table knows', () => {
    const inQuote = { key: 'set_company_in_quote', passed: true, note: null, observed: MSG_PENSION, expected: 'הראל' };
    assert.deepEqual(setCompany('row-pension', 'הראל'), {
      message: null,
      checks: [ALLOWS, inQuote, { key: 'set_company_recognised', passed: true, note: null, observed: 'harel', expected: null }],
    });
    const ctx = ctxOf({ intake: intake({ inboundTexts: new Map([['msg-4', 'הכסף בחברת הגמל של סבא']]) }) });
    assert.deepEqual(setCompany('row-pension', 'חברת הגמל של סבא', quote('msg-4', 'הכסף בחברת הגמל של סבא'), undefined, ctx), {
      message: null,
      checks: [
        ALLOWS,
        { key: 'set_company_in_quote', passed: true, note: null, observed: 'הכסף בחברת הגמל של סבא', expected: 'חברת הגמל של סבא' },
        { key: 'set_company_recognised', passed: true, note: null, observed: 'not in table', expected: null },
      ],
    });
  });

  it('the first fault answers: the status before the type, the row before the evidence, the evidence before the company', () => {
    // An approved property row: not pending, and not an institution-bound type.
    assert.equal(setCompany('row-contract', '', null).message, 'set_company of row-contract: document row-contract is approved — only a pending row can take a company');
    assert.equal(
      setCompany('row-tabu', '', null).message,
      'set_company of row-tabu: document row-tabu is a real_estate row — only a bank, fund or policy row (an institution-bound type) names a company',
    );
    assert.equal(setCompany('row-pension', '', null).message, 'set_company of row-pension needs a client quote and none was given — fill evidence_message_id and evidence_quote');
  });
});

describe('pinned texts: ask_team (validateTeamQuestion)', () => {
  const ask = (question: string, why = 'הלקוח שאל', evidenceMessageId = '') => ({ question, why, evidenceMessageId });
  const ctx = ctxOf({ fenceToken: 'a1b2c3d4' });
  const open = ctxOf({ fenceToken: 'a1b2c3d4', openTeamQuestion: { id: 'q1', question: 'האם צריך אישור ניהול ספרים?', askedAt: new Date('2026-12-01T09:30:45Z') } });

  it('an empty question', () => {
    assert.equal(refusal(() => validateTeamQuestion(ask('  '), ctx)), 'ask_team: the question is empty — write the question for the team member, or drop the call');
  });

  it('a question for the team is already open (its text is cut at 120 characters)', () => {
    assert.equal(
      refusal(() => validateTeamQuestion(ask('ומה עם מס שבח?'), open)),
      'ask_team: a question for the team is already open since 2026-12-01 09:30 ("האם צריך אישור ניהול ספרים?") — do not ask again; tell the client the office is still checking if they ask, and continue with the rest',
    );
    const long = ctxOf({ openTeamQuestion: { id: 'q1', question: 'א'.repeat(130), askedAt: new Date('2026-01-05T23:59:59Z') } });
    assert.equal(
      refusal(() => validateTeamQuestion(ask('ומה עם מס שבח?'), long)),
      `ask_team: a question for the team is already open since 2026-01-05 23:59 ("${'א'.repeat(120)}") — do not ask again; tell the client the office is still checking if they ask, and continue with the rest`,
    );
  });

  it('the fence token in the question, or in the reason', () => {
    assert.equal(refusal(() => validateTeamQuestion(ask('מה זה a1b2c3d4?'), ctx)), `ask_team: the question ${FENCE_TEXT}`);
    assert.equal(refusal(() => validateTeamQuestion(ask('מה זה?', 'כתוב a1b2c3d4'), ctx)), `ask_team: the question ${FENCE_TEXT}`);
    assert.equal(
      `ask_team: the question ${FENCE_TEXT}`,
      'ask_team: the question contains the internal section code of the input — never repeat section borders or their code; write the text again without it',
    );
  });

  it('a cited message that is not an inbound message of the thread', () => {
    assert.equal(
      refusal(() => validateTeamQuestion(ask('האם צריך אישור?', 'הלקוח שאל', ' msg-9 '), ctx)),
      "ask_team: evidence_message_id \"msg-9\" is not an inbound message of this thread — cite a real message id or ''",
    );
  });

  it('a tool with a name of its own reads it in every text', () => {
    const tool = 'ask_office_team_a_question';
    assert.equal(
      refusal(() => validateTeamQuestion(ask(''), ctx, tool)),
      'ask_office_team_a_question: the question is empty — write the question for the team member, or drop the call',
    );
    assert.equal(
      refusal(() => validateTeamQuestion(ask('ומה עם מס שבח?'), open, tool)),
      'ask_office_team_a_question: a question for the team is already open since 2026-12-01 09:30 ("האם צריך אישור ניהול ספרים?") — do not ask again; tell the client the office is still checking if they ask, and continue with the rest',
    );
    assert.equal(refusal(() => validateTeamQuestion(ask('מה זה a1b2c3d4?'), ctx, tool)), `ask_office_team_a_question: the question ${FENCE_TEXT}`);
    assert.equal(
      refusal(() => validateTeamQuestion(ask('האם צריך אישור?', 'הלקוח שאל', 'msg-9'), ctx, tool)),
      "ask_office_team_a_question: evidence_message_id \"msg-9\" is not an inbound message of this thread — cite a real message id or ''",
    );
  });

  it('the first fault answers: the empty question before the open one, the open one before the fence token, the fence token before the cited message', () => {
    assert.equal(refusal(() => validateTeamQuestion(ask(' ', 'a1b2c3d4', 'msg-9'), open)), 'ask_team: the question is empty — write the question for the team member, or drop the call');
    assert.equal(
      refusal(() => validateTeamQuestion(ask('מה זה a1b2c3d4?', 'הלקוח שאל', 'msg-9'), open)),
      'ask_team: a question for the team is already open since 2026-12-01 09:30 ("האם צריך אישור ניהול ספרים?") — do not ask again; tell the client the office is still checking if they ask, and continue with the rest',
    );
    assert.equal(refusal(() => validateTeamQuestion(ask('מה זה a1b2c3d4?', 'הלקוח שאל', 'msg-9'), ctx)), `ask_team: the question ${FENCE_TEXT}`);
  });
});
