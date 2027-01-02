import type { CatalogDocumentType } from '../declarationOfCapital/catalog.js';
import type { DecisionTool } from '../declarationOfCapital/decisionTools.js';
import type { PromptSection } from './promptFile.js';

/** One answer a question offers: the text on the button, the list row or the checkbox. */
export interface IntakeOption {
  /** Stable id, persisted in client_answers.option_ids and carried by a tap. */
  id: string;
  labelHe: string;
  /** "None of these": never together with another option. */
  none?: boolean;
}

/**
 * One predefined intake question of an agent type (openspec `intake-questions`):
 * code sends it in its fixed wording (openspec `questionnaire-conversation`),
 * and the answer is stored from a tap, or by the planner from the client's own
 * words. Keys and option ids are persisted — treat them as frozen once shipped.
 */
export interface IntakeQuestion {
  /** Stable id, persisted in client_answers.question_key. */
  key: string;
  /** The question as the client is asked it; {{tax_year}} is rendered per client. */
  textHe: string;
  /** The wording for a client who is not married, where `textHe` speaks of the spouse. */
  textAloneHe?: string;
  /** The topic in a few words, for the summary the client approves. */
  topicHe: string;
  /** One answer out of the options, several of them, or the client's own text. */
  kind: 'one' | 'several' | 'text';
  /** Empty for a text question. */
  options: readonly IntakeOption[];
  /** Asked only when the answer to `key` holds one of the `options`; absent = always asked. */
  dueWhen?: { key: string; options: readonly string[] };
  /** The WhatsApp form of a question with several answers (openspec `whatsapp-question-forms`). */
  formKey?: string;
  /** The catalog type keys this question's answer decides (possibly none). */
  decides: readonly string[];
}

/**
 * What differs between the collector agent types that share the engine in
 * `declarationOfCapital/` (openspec `annual-report-agent`): the document
 * catalog, the planner's prompt and tool list, how intake starts, and the
 * fixed Hebrew wording that names the work. The engine asks for the profile of
 * the client's agent type (`profileFor`) instead of reading capital-declaration
 * constants.
 */
export interface CollectorProfile {
  /** Registry id, matches agent_instances.agent_type. */
  agentType: string;
  /** The document types every new client is seeded with. */
  catalog: readonly CatalogDocumentType[];
  /** The sections of the planner's system-prompt template, in order: one .md file each in the type's prompt/ folder. */
  promptSections: readonly PromptSection[];
  /** The planner's system-prompt template: `promptSections` joined with one blank line. */
  promptTemplate: string;
  /**
   * The type's own text for a block of the system instructions that is
   * otherwise shared (shared/prompt/): the section `id` is the name of its
   * file in the type's prompt/ folder. Absent = the shared text.
   */
  ownBlocks?: Partial<Record<'scheduling_contract' | 'input_safety' | 'calendar', PromptSection>>;
  /** The planner's tools: the same list in the same order on every request of this type. */
  tools: readonly DecisionTool[];
  /**
   * How the calls of one model step run: `grouped` = calls that belong together
   * are rebuilt into one answer and judged as a unit (declaration of capital);
   * `standalone` = every tool works alone and checks itself, and a call that
   * ends the run must be the only call of its step (openspec
   * `annual-report-planner-tools`, standaloneStep.ts).
   */
  stepRunner: 'grouped' | 'standalone';
  /** How many model steps one planner run may take; reached without an ending, the run fails. */
  maxSteps: number;
  /**
   * How the document list is first settled: `form` = a questionnaire the client
   * filled before the conversation pre-resolves it (declaration of capital);
   * `questions` = the agent asks the type's intake questions in the chat;
   * `conversation` = no form and no fixed question list: every line starts
   * open and the planner settles it by asking the client in its own words
   * (openspec `capital-declaration-formless`).
   */
  intake: 'form' | 'questions' | 'conversation';
  /**
   * What the documents are collected for. Rules that belong to the work and not
   * to one agent type read this (a download site that keeps only capital
   * declaration files, documentFetch/deliver.ts).
   */
  work: 'capital_declaration' | 'annual_report';
  /**
   * Templates of another agent type this type uses as its own (openspec
   * `whatsapp-templates`, "A template belongs to one agent type"): the rows of
   * `agentType` whose purpose is listed. Absent = only the type's own templates.
   */
  templatesFrom?: { agentType: string; purposes: readonly ('reopen' | 'handoff')[] };
  /**
   * Who writes the follow-ups to a silent client (openspec `weekly-reminder`):
   * `planner` = the planner writes each one and picks its time (declaration of
   * capital); otherwise code sends the type's fixed `reopen` template every
   * `everyDays` days, and its `intro` template as the first message, and the
   * planner only answers.
   */
  followUps: 'planner' | { everyDays: number };
  /** The intake questions of the type; empty for a `form` type. */
  questions: readonly IntakeQuestion[];
  /** "for the <work>" as fixed texts say it: "להצהרת ההון" / "לדוח השנתי לשנת 2025". */
  forWorkHe(taxYear: number): string;
  /**
   * The sentence the file-reading prompt opens with: what the documents are
   * collected for and how a document of another year is treated.
   * {{tax_year}} is rendered by the caller.
   */
  yearContextHe: string;
  /** What the file-reading prompt says of a date-dependent list item; {{tax_year}} is rendered by the caller. */
  dateRuleHe: string;
  /**
   * Where the marital status of a client of the type comes from, as CLIENT
   * IDENTITY names it in brackets after the status ("married (CRM card)").
   * Absent = "questionnaire": the text of a type whose clients fill a form.
   */
  maritalStatusSourceEn?: string;
  /**
   * What kind of typed content the text security screen reads for a client of
   * the type: the value of {{typed_content}} in its instructions
   * (shared/injectionScreen.ts). Absent = the shared phrase, which names form
   * answers too.
   */
  screenTypedContentHe?: string;
  features: {
    /** Website downloads (WEBSITE DOWNLOADS section, `document_fetch`, the one-time-code routing). */
    documentFetch: boolean;
    /** A fund / account row without a company is clarified with the client (`set_company`). */
    companyClarification: boolean;
    /** Facts the client states in the chat instead of a paper (`state_cost`, `state_vehicle`). */
    chatStatedFacts: boolean;
  };
  /**
   * The catalog type of THIS profile a downloaded document belongs to, given
   * the capital-declaration type key a fetch provider names
   * (`FetchDocumentType.catalogTypeKey`).
   */
  fetchTypeKey(capitalTypeKey: string): string;
}
