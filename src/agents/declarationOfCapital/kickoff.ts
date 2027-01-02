import { profileOrCapital } from '../shared/collectorProfile.js';
import { formItemOfRow } from './formItemOfRow.js';
import * as clients from '../../db/queries/clients.js';
import * as clientDocuments from '../../db/queries/clientDocuments.js';
import { fetchItemDetails, fetchUsers, type ItemDetails } from '../shared/mondayData.js';
import * as users from '../../db/queries/users.js';
import * as accountantStaff from '../../db/queries/accountantStaff.js';
import { matchTaxAdvisor, type StoredTaxAdvisor } from './taxAdvisor.js';
import type { MondayUsersLookup } from './taxAdvisorBackfillRules.js';
import { parseTaxYearCell } from '../shared/taxYear.js';
import { normalizeE164 } from '../../util/phone.js';
import { syntheticWaEmail } from '../../util/syntheticEmail.js';
import { recordAudit } from '../../audit/audit.js';
import { publishInstanceClientsUpdated } from '../../events/clientEvents.js';
import { logger } from '../../util/logger.js';
import { sanitizeInline, sanitizeUntrusted } from '../shared/promptSafety.js';
import { catalogSeedRows } from './catalog.js';
import { crmIdNumber, spouseFromCards } from './crmIdentity.js';
import { EMPTY_SPOUSE, readMaritalStatus, readSpouse, sameSpouse, spouseToStored, type MaritalStatus, type SpouseOnFile } from './spouseIdentity.js';
import { maskId } from '../shared/gateChecks.js';
import { getAgentTypeIfKnown } from '../registry.js';
import { enrollsPaused } from '../../orchestration/holdRule.js';
import type { ItemColumnDetail } from '../shared/mondayData.js';
import type { FormAnswer } from './formIntake.js';
import type { BoardSource } from '../shared/clientSources.js';
import type { AgentInstanceRow, ClientRow } from '../../db/types.js';

/**
 * The declaration-of-capital kickoff resolution: the webhook's board row (the
 * declarations board) carries no phone — the client's identity lives on two
 * connect-boards links. This module follows them:
 *
 *   declarations row ── crmLinkColumnId ──▶ CRM item (phone, name, ת"ז)
 *                    └─ formLinkColumnId ─▶ questionnaire item (the answers)
 *
 * and returns (enrolling first if needed) the phone-keyed client plus the form
 * answers the pre-resolution (formIntake.ts) maps onto the checklist. The
 * engagement is keyed by the row's file number + declaration year; the year is
 * per-client (agent_fields.tax_year) and drives the seeded checklist, the
 * prompts and the verification date checks.
 */

/** Title fallback when the CRM board has no phone-typed column. The id cell rule lives in crmIdentity.ts. */
const PHONE_TITLE = /phone|mobile|cell|טלפון|נייד/i;

/** monday column types that can never be a form question's answer. */
const NON_ANSWER_TYPES = new Set(['board_relation', 'mirror', 'subtasks', 'file', 'formula', 'button']);

/**
 * The answered questionnaire pairs as persisted on the client
 * (agent_fields.form_answers), sanitized at write time: the conversation
 * prompt renders them each turn (SUBMITTED QUESTIONNAIRE section) so clarify
 * questions can reference what the client actually wrote, without refetching
 * monday. Blank answers are not stored — they pre-resolve their rows at
 * intake (formIntake.ts) and carry no phrasing value for the interview.
 */
export function storableFormAnswers(formAnswers: FormAnswer[]): Array<{ question: string; answer: string }> {
  return formAnswers
    .map((a) => ({ question: sanitizeInline(a.question, 300), answer: sanitizeUntrusted(a.answer, 1500) }))
    .filter((a) => a.question !== '' && a.answer.trim() !== '');
}

function findPhone(crm: ItemDetails): string | null {
  const typed = crm.columns.find((c) => c.type === 'phone' && c.text !== '');
  const titled = typed ?? crm.columns.find((c) => PHONE_TITLE.test(c.title.trim()) && c.text !== '');
  return titled ? normalizeE164(titled.text) : null;
}

export interface DeclarationIntake {
  client: ClientRow;
  /** The submitted questionnaire's question/answer pairs ([] when the form link is missing/empty). */
  formAnswers: FormAnswer[];
  taxYear: number;
  /** The advisor read from the row (openspec `client-tax-advisor`): null = cell empty, undefined = column not mapped. */
  taxAdvisor?: StoredTaxAdvisor | null;
}

/** The advisor facts a kickoff audit entry names (nothing when none was read). */
export function taxAdvisorAuditDetail(advisor: StoredTaxAdvisor | null | undefined): Record<string, unknown> {
  return advisor ? { taxAdvisor: { name: advisor.name, match: advisor.match } } : {};
}

/**
 * The tax advisor named on the row (openspec `client-tax-advisor`): the first
 * person of the mapped people column, resolved to name, email and phone through the
 * account's users and matched to the accountant or to a row of the
 * accountant's staff list. undefined = no column mapped (leave what is
 * stored); null = cell empty (clear). Never throws: a users lookup that fails
 * (token without users:read, monday down) stores the cell's display name as
 * unmatched and warns.
 */
export async function resolveTaxAdvisor(
  instance: AgentInstanceRow,
  board: BoardSource,
  row: ItemDetails,
  accessToken: string,
  log: Record<string, unknown>,
  // The users lookup; the admin backfill (taxAdvisorBackfill.ts) passes a per-run memo (taxAdvisorBackfillRules.ts).
  lookup: MondayUsersLookup = fetchUsers,
): Promise<StoredTaxAdvisor | null | undefined> {
  if (!board.taxAdvisorColumnId) return undefined;
  const cell = row.columns.find((c) => c.id === board.taxAdvisorColumnId);
  if (!cell || cell.personIds.length === 0) return null;
  if (cell.personIds.length > 1) {
    logger.info('declaration kickoff: advisor cell names several people, taking the first', { ...log, count: cell.personIds.length });
  }
  const mondayUserId = cell.personIds[0]!;
  // The cell text is "name, name" for several people — the first is ours.
  const cellName = cell.text.split(',')[0]?.trim() || '';
  let person = { name: cellName, email: null as string | null, phone: null as string | null, mondayUserId };
  try {
    const found = (await lookup(accessToken, [mondayUserId]))[0];
    if (found) person = { name: found.name || cellName, email: found.email || null, phone: found.phone || null, mondayUserId };
    else logger.warn('declaration kickoff: advisor user not found in the monday account', { ...log, mondayUserId });
  } catch (err) {
    logger.warn('declaration kickoff: advisor email unavailable (reconnect monday for users:read)', {
      ...log,
      mondayUserId,
      error: err instanceof Error ? err.message : String(err),
    });
  }
  if (!person.email) return matchTaxAdvisor(person, null, null);
  const accountant = await users.getById(instance.user_id);
  const staffRow = await accountantStaff.findForAccountantByEmail(instance.user_id, person.email);
  const advisor = matchTaxAdvisor(person, accountant?.email ?? null, staffRow ? { id: staffRow.id, email: staffRow.email } : null);
  if (advisor.match === 'none') logger.info('declaration kickoff: advisor is on no staff list', { ...log, mondayUserId });
  return advisor;
}

/**
 * What enrolls a declaration-of-capital client, whichever way it was read:
 * the monday cards (resolveDeclarationClient) or the admin's test form
 * (testClient.ts, openspec `admin-test-client`).
 */
export interface DeclarationIdentity {
  name: string;
  waPhone: string;
  taxYear: number;
  idNumber: string | null;
  fileNumber: string | null;
  spouse: SpouseOnFile;
  maritalStatus: MaritalStatus | null;
  /** Already sanitized pairs (storableFormAnswers); [] = none stored. */
  formAnswers: Array<{ question: string; answer: string }>;
  /** Source-specific agent_fields (the monday ids of a kickoff client). */
  extraFields?: Record<string, unknown>;
}

/** The masked spouse facts an enrollment audit entry names (nothing when no spouse is known). */
export function spouseAuditDetail(s: SpouseOnFile): Record<string, unknown> {
  return s.name || s.idNumber ? { spouseName: s.name, spouseId: s.idNumber ? maskId(s.idNumber) : null, spouseSources: [s.nameSource, s.idSource] } : {};
}

/**
 * Inserts the client (paused while the instance's first-message approval is on,
 * so its first message is drafted and held — openspec `first-message-approval`;
 * running when it is off, so the first message is queued for its planned
 * time), stores the identity on agent_fields, seeds the catalog checklist for
 * the declaration year and tells the workspace. The caller records the audit
 * entry (its actor differs per source) and handles a phone collision (23505)
 * its own way.
 */
export async function enrollDeclarationClient(
  instance: AgentInstanceRow,
  identity: DeclarationIdentity,
  opts: { isTest?: boolean } = {},
): Promise<ClientRow> {
  const client = await clients.insert({
    userId: instance.user_id,
    agentInstanceId: instance.id,
    name: identity.name,
    emailAddress: syntheticWaEmail(identity.waPhone),
    phone: identity.waPhone,
    paused: enrollsPaused({
      manualKickoff: getAgentTypeIfKnown(instance.agent_type)?.manualKickoff === true,
      firstMessageApproval: instance.first_message_approval,
    }),
    isTest: opts.isTest ?? false,
    agentFields: {
      ...(identity.extraFields ?? {}),
      ...(identity.formAnswers.length > 0 ? { form_answers: identity.formAnswers } : {}),
      tax_year: identity.taxYear,
      ...(identity.fileNumber ? { file_number: identity.fileNumber } : {}),
      ...(identity.idNumber ? { id_number: identity.idNumber } : {}),
      ...(identity.spouse.name || identity.spouse.idNumber ? { spouse: spouseToStored(identity.spouse) } : {}),
      ...(identity.maritalStatus ? { marital_status: identity.maritalStatus } : {}),
    },
  });
  // The catalog checklist, rendered for THIS client's declaration year.
  // The catalog of the instance's agent type (openspec `annual-report-agent`).
  for (const doc of catalogSeedRows(identity.taxYear, profileOrCapital(instance.agent_type).catalog)) {
    await clientDocuments.insert({
      clientId: client.id,
      name: doc.name,
      description: doc.description,
      typeKey: doc.typeKey,
      status: 'unresolved',
    });
  }
  publishInstanceClientsUpdated(instance.id);
  return client;
}

/**
 * Resolves the webhook's declarations-board row to its (possibly just-enrolled)
 * client. Null (with a warn log) whenever a link in the chain is missing — the
 * webhook treats that as "not startable", answers 200 and waits for the board
 * to be fixed.
 */
export async function resolveDeclarationClient(
  instance: AgentInstanceRow,
  board: BoardSource,
  itemId: string,
  accessToken: string,
): Promise<DeclarationIntake | null> {
  const log = { instanceId: instance.id, boardId: board.boardId, itemId };

  const row = await fetchItemDetails(accessToken, itemId);
  if (!row) {
    logger.warn('declaration kickoff: board item not found / not visible', log);
    return null;
  }
  const column = (id: string | undefined) => (id ? row.columns.find((c) => c.id === id) : undefined);

  const crmItemId = column(board.crmLinkColumnId)?.linkedItemIds[0];
  if (!crmItemId) {
    logger.warn('declaration kickoff: row has no linked CRM item', log);
    return null;
  }
  const crm = await fetchItemDetails(accessToken, crmItemId);
  if (!crm) {
    logger.warn('declaration kickoff: linked CRM item not found / not visible', { ...log, crmItemId });
    return null;
  }
  const waPhone = findPhone(crm);
  if (!waPhone) {
    logger.warn('declaration kickoff: linked CRM item has no usable phone', { ...log, crmItemId });
    return null;
  }
  const clientName = crm.itemName.trim() || row.itemName.trim() || waPhone;
  const idNumber = crmIdNumber(crm.columns);

  const fileNumber = column(board.fileNumberColumnId)?.text || undefined;
  // The declaration year is the engagement identity (file number + year) and
  // scopes every date-dependent document — a row without a parseable year is
  // not started; there is deliberately no instance-level fallback.
  const taxYear = parseTaxYearCell(column(board.yearColumnId)?.text);
  if (taxYear === null) {
    logger.warn('declaration kickoff: row has no parseable declaration year (map the year column and fill the cell)', log);
    return null;
  }

  // The submitted questionnaire: every answerable column of the linked
  // responses-board item, as question (column title) / answer (cell text).
  // Only a type whose intake is a questionnaire has one (openspec
  // `annual-report-agent`, `capital-declaration-formless`): a type that asks
  // in the chat reads no form item, also when the stored board mapping still
  // names a form link column, and is not warned about a missing link.
  const { formItemId, missingLink } = formItemOfRow(instance.agent_type, column(board.formLinkColumnId)?.linkedItemIds);
  let formAnswers: FormAnswer[] = [];
  let formColumns: ItemColumnDetail[] = [];
  if (formItemId) {
    const form = await fetchItemDetails(accessToken, formItemId);
    if (!form) {
      logger.warn('declaration kickoff: linked questionnaire item not found / not visible', { ...log, formItemId });
    } else {
      formColumns = form.columns;
      // Empty cells are kept: a question the client left blank means "I don't
      // have this" and pre-resolves its type to not_required (formIntake.ts).
      formAnswers = form.columns
        .filter((c) => !NON_ANSWER_TYPES.has(c.type))
        .map((c) => ({ question: c.title, answer: c.text }));
    }
  } else if (missingLink) {
    logger.warn('declaration kickoff: row has no linked questionnaire item', log);
  }

  const storedAnswers = storableFormAnswers(formAnswers);
  const taxAdvisor = await resolveTaxAdvisor(instance, board, row, accessToken, log);
  let client = await clients.getByWaPhoneForInstance(instance.id, waPhone);
  // The one spouse + marital status the cards state (openspec `spouse-identity`):
  // questionnaire cells first, CRM cells second, merged onto what is on file.
  const household = spouseFromCards(client ? readSpouse(client.agent_fields) : EMPTY_SPOUSE, formColumns, crm.columns);
  const spouseAudit = spouseAuditDetail;
  if (!client) {
    try {
      client = await enrollDeclarationClient(instance, {
        name: clientName,
        waPhone,
        taxYear,
        idNumber: idNumber ?? null,
        fileNumber: fileNumber ?? null,
        spouse: household.spouse,
        maritalStatus: household.maritalStatus,
        formAnswers: storedAnswers,
        extraFields: {
          monday_board_id: board.boardId,
          monday_item_id: itemId,
          monday_crm_item_id: crmItemId,
          ...(formItemId ? { monday_form_item_id: formItemId } : {}),
          ...(taxAdvisor ? { tax_advisor: taxAdvisor } : {}),
        },
      });
      recordAudit({
        actorType: 'system',
        action: 'client.auto_enrolled',
        agentInstanceId: instance.id,
        clientId: client.id,
        detail: {
          clientName,
          waPhone,
          taxYear,
          ...(fileNumber ? { fileNumber } : {}),
          ...spouseAudit(household.spouse),
          ...(household.maritalStatus ? { maritalStatus: household.maritalStatus } : {}),
          ...taxAdvisorAuditDetail(taxAdvisor),
          source: 'monday_kickoff',
        },
      });
      logger.info('declaration kickoff: client enrolled', { ...log, clientId: client.id, waPhone, taxYear });
    } catch (err) {
      // 23505 = enrolled concurrently (double webhook delivery) — take the winner's row.
      if (err instanceof Error && 'code' in err && (err as { code?: string }).code === '23505') {
        client = await clients.getByWaPhoneForInstance(instance.id, waPhone);
      }
      if (!client) {
        logger.error('declaration kickoff: client enrollment failed', err, log);
        return null;
      }
    }
  } else {
    // Re-fired webhook / pre-existing client: keep the engagement identity fresh.
    const previousSpouse = readSpouse(client.agent_fields);
    const spouseChanged = !sameSpouse(previousSpouse, household.spouse);
    const maritalChanged = household.maritalStatus !== null && household.maritalStatus !== readMaritalStatus(client.agent_fields);
    await clients
      .setDeclarationEngagement(client.id, {
        taxYear,
        ...(fileNumber ? { fileNumber } : {}),
        ...(idNumber ? { idNumber } : {}),
        crmItemId,
        ...(formItemId ? { formItemId } : {}),
        ...(storedAnswers.length > 0 ? { formAnswers: storedAnswers } : {}),
        ...(spouseChanged ? { spouse: spouseToStored(household.spouse) } : {}),
        ...(maritalChanged && household.maritalStatus ? { maritalStatus: household.maritalStatus } : {}),
        // Re-read every kickoff: a new person replaces the stored one, an empty cell clears it.
        ...(taxAdvisor !== undefined ? { taxAdvisor: taxAdvisor ? { ...taxAdvisor } : null } : {}),
      })
      .catch((err) => logger.error('declaration kickoff: engagement backfill failed', err, { ...log, clientId: client!.id }));
    if (spouseChanged || maritalChanged) {
      // A card value replacing (or first stating) the spouse — including one
      // that replaces a document-inferred id — is audited with both masked ids.
      recordAudit({
        actorType: 'system',
        action: 'client.spouse_updated',
        agentInstanceId: instance.id,
        clientId: client.id,
        detail: {
          clientName: client.name,
          previous: spouseAudit(previousSpouse),
          ...spouseAudit(household.spouse),
          ...(household.maritalStatus ? { maritalStatus: household.maritalStatus } : {}),
          source: 'monday_kickoff',
        },
      });
    }
  }

  if (!client.wa_phone) {
    // insert() drops the number on a collision with another client of the
    // instance — a WhatsApp-only client without one can never be messaged.
    logger.warn('declaration kickoff: client has no WhatsApp number (collision?)', { ...log, clientId: client.id });
  }
  return { client, formAnswers, taxYear, taxAdvisor };
}
