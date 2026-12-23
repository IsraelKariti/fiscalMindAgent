import { documentTypeSpec, GENERIC_DOCUMENT_TYPE } from '../declarationOfCapital/documentTypes/index.js';
import { EXTRACTION_PLACEHOLDER_MEANINGS, type FieldKind } from '../declarationOfCapital/documentTypes/types.js';
import { profileFor } from './collectorProfile.js';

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
}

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
  };
}
