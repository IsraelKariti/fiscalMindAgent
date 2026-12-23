import { documentTypeSpec, GENERIC_DOCUMENT_TYPE } from '../declarationOfCapital/documentTypes/index.js';
import { EXTRACTION_PLACEHOLDER_MEANINGS, type FieldKind } from '../declarationOfCapital/documentTypes/types.js';
import type { CollectorProfile } from './collectorProfileTypes.js';
import { describeLlmStagesStatic } from '../../llm/llmStages.js';
import type { LlmCallPurpose } from '../../llm/modelCatalog.js';
import { llmStagesOfAgentType, profileFor } from './collectorProfile.js';
import { catalogTextReaders, type CatalogTextReader } from './stageVariables.js';

/**
 * The document types of one agent type as the documents tab of the admin's
 * agent type screen shows them (openspec `admin-agent-type-page`, "The screen
 * has a documents tab", GET /api/admin/agent-types/:agentType/documents):
 * every text the models are told about a type. Read from the catalog and the
 * document type modules the file check itself reads, so the tab cannot drift
 * from the code. Every text is unfilled: a `{{name}}` stays as written.
 */
export interface AgentTypeDocuments {
  agentType: string;
  /** The `{{name}}` variables the texts of this answer hold, with a Hebrew meaning: those of the instructions first, in the order they first appear. */
  variables: { name: string; meaning: string }[];
  /** One entry per type of the agent type's catalog, in catalog order. */
  types: AgentTypeDocumentType[];
  /** The instructions of a list item with no catalog type, and of a type with no instructions of its own. */
  shared: { key: string; prompt: string };
  /**
   * Everything that reads each catalog text of a document type of this agent
   * type (openspec `admin-agent-type-page`, "A catalog text names who reads
   * it"): the same for every type. `papers` = the names and the guidance of
   * the papers.
   */
  readers: { itemName: AgentTypeDocumentReader[]; description: AgentTypeDocumentReader[]; hint: AgentTypeDocumentReader[]; papers: AgentTypeDocumentReader[] };
}

/** One reader of a catalog text: a stage (with the variable or the input section that carries the text), or a code step that copies the text into a list item. */
export type AgentTypeDocumentReader =
  | { kind: 'stage'; purpose: LlmCallPurpose; name: string; via: string }
  | { kind: 'code'; label: string };

export interface AgentTypeDocumentType {
  key: string;
  /** A few words naming the type (the catalog's short name). */
  name: string;
  /** The name of the list item of this type, as the catalog writes it. */
  itemName: string;
  description: string;
  /** The guidance for recognising a file of this type; absent when the catalog has none. */
  hint?: string;
  /** The papers the type accepts, in catalog order; empty for a type with no papers. */
  papers: { key: string; name: string; hint?: string }[];
  /** The system instructions of the file_content_extraction call for this type; null = the type has no module of its own and is checked with `shared`. */
  prompt: string | null;
  /** The fields the type reads beside the common ones, in answer order. */
  fields: { key: string; label: string; kind: FieldKind; required: boolean; min?: number }[];
  /** Whether the file check instructions of this type hold the whole description / the whole recognition guidance as fixed text. Read from the instructions themselves. */
  fixedCopy: { description: boolean; hint: boolean };
}

/** The names of the `{{name}}` variables the texts hold, in the order they first appear. */
function placeholdersOf(texts: readonly string[]): string[] {
  const found = new Set<string>();
  for (const text of texts) for (const m of text.matchAll(/\{\{\s*([a-z_]+)\s*\}\}/g)) found.add(m[1] ?? '');
  return [...found].filter(Boolean);
}

/** Describes the document types of one agent type, or returns undefined for a type with no collector profile. */
export function describeAgentTypeDocuments(agentType: string): AgentTypeDocuments | undefined {
  const profile = profileFor(agentType);
  if (!profile) return undefined;
  const types: AgentTypeDocumentType[] = profile.catalog.map((type) => {
    const spec = documentTypeSpec(type.key);
    const own = spec !== GENERIC_DOCUMENT_TYPE;
    return {
      key: type.key,
      name: type.shortNameHe,
      itemName: type.nameHe,
      description: type.descriptionHe,
      ...(type.analysisHintHe ? { hint: type.analysisHintHe } : {}),
      papers: (type.papers ?? []).map((paper) => ({ key: paper.key, name: paper.shortNameHe, ...(paper.analysisHintHe ? { hint: paper.analysisHintHe } : {}) })),
      prompt: own ? spec.prompt : null,
      fixedCopy: {
        description: own && spec.prompt.includes(type.descriptionHe),
        hint: own && !!type.analysisHintHe && spec.prompt.includes(type.analysisHintHe),
      },
      fields: own
        ? spec.fields.map((field) => ({ key: field.key, label: field.labelHe, kind: field.kind, required: field.required, ...(field.min !== undefined ? { min: field.min } : {}) }))
        : [],
    };
  });
  const shared = { key: GENERIC_DOCUMENT_TYPE.key, prompt: GENERIC_DOCUMENT_TYPE.prompt };
  // The instructions first, so their variables lead; then the catalog texts, which can hold the tax year on their own.
  const texts = [
    ...types.flatMap((type) => (type.prompt ? [type.prompt] : [])),
    shared.prompt,
    ...types.flatMap((type) => [type.itemName, type.description, type.hint ?? '', ...type.papers.map((paper) => paper.hint ?? '')]),
  ];
  return {
    agentType: profile.agentType,
    variables: placeholdersOf(texts).map((name) => ({ name, meaning: EXTRACTION_PLACEHOLDER_MEANINGS[name] ?? '' })),
    types,
    shared,
    readers: readersOf(profile),
  };
}

/** The readers of the catalog texts of one agent type, with the Hebrew name of every stage; the two paper texts are one list. */
function readersOf(profile: CollectorProfile): AgentTypeDocuments['readers'] {
  const runs = new Set<LlmCallPurpose>(llmStagesOfAgentType(profile.agentType));
  const stages = describeLlmStagesStatic().filter((stage) => runs.has(stage.purpose));
  const nameOf = new Map(stages.map((stage) => [stage.purpose, stage.nameHe]));
  const bySource = catalogTextReaders(
    profile,
    stages.map((stage) => stage.purpose),
  );
  const named = (readers: readonly CatalogTextReader[]): AgentTypeDocumentReader[] =>
    readers.map((reader) => (reader.kind === 'stage' ? { ...reader, name: nameOf.get(reader.purpose) ?? reader.purpose } : reader));
  // A stage that reads both the name and the guidance of a paper through one variable is one reader of the papers.
  const papers = [...bySource['catalog.paperName'], ...bySource['catalog.paperHint']].filter(
    (reader, i, all) => all.findIndex((other) => JSON.stringify(other) === JSON.stringify(reader)) === i,
  );
  return {
    itemName: named(bySource['catalog.itemName']),
    description: named(bySource['catalog.description']),
    hint: named(bySource['catalog.hint']),
    papers: named(papers),
  };
}
