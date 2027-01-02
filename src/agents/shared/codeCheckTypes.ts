import type { LlmCallPurpose } from '../../llm/modelCatalog.js';
import type { DecisionToolName } from '../declarationOfCapital/decisionTools.js';

/**
 * The shape of one entry of the list of code checks (codeChecks.ts). Kept
 * apart from the list so the files of the entries (codeCheckEntries/) and the
 * list can import it without a loop.
 */

/** What happens when a check fails. */
export type CodeCheckOutcome =
  /** The tool call is refused; the model reads why as the result of the call and may call again. */
  | 'refuse_call'
  /** The proposed match or verdict is dropped; the rest of the answer is used. */
  | 'drop'
  /** The file is not accepted for the item. */
  | 'reject_file'
  /** The answer is not used. */
  | 'answer_not_used'
  /** Reported for information; the check never fails. */
  | 'info_only';

/** Where the file of a check lives. */
export type CodeCheckHome =
  /** The engine both agent types run on: src/agents/declarationOfCapital/checks/. */
  | 'engine'
  /** A tool only the annual report agent has: src/agents/annualReport/checks/. */
  | 'annual'
  /** The rules that live in src/agents/shared/: src/agents/shared/checks/. */
  | 'shared';

/** The agent types a check can apply to. */
export type CheckAgentType = 'declaration_of_capital' | 'annual_report_assistant' | 'capital_declaration_formless';

/** The key the conversation trace lists a check under when a gate reports one entry per document type. */
export const TRACE_KEY_DOCUMENT_TYPE = '<type_key>';

/** The key the conversation trace lists a check of the message judge's gate under: the key of the judgment it acted on. */
export const TRACE_KEY_JUDGMENT = '<judgment_key>';

/** One check as its list writes it. */
export interface CodeCheckEntry {
  /** Stable id, lower case with underscores. A check that reports a key in its gate's `checks` list keeps that key. */
  id: string;
  /** The stage whose answer the check checks. */
  stage: LlmCallPurpose;
  home: CodeCheckHome;
  /** Planner only: the tools the check applies to, by their shared names. Absent = a check of the whole turn. */
  tools?: readonly DecisionToolName[];
  /** Set only when the check does not apply to both agent types. A check with home `annual` applies to the annual report agent only. */
  agentTypes?: readonly CheckAgentType[];
  /** Hebrew: a short name of what must hold. */
  nameHe: string;
  /** Hebrew: one line on what the check checks. */
  checksHe: string;
  outcome: CodeCheckOutcome;
  /**
   * The key the conversation trace lists the check under, when it is not the
   * id (a planner rule under `business_rules`). null = the trace lists the
   * check under no key.
   */
  traceKey?: string | null;
}
