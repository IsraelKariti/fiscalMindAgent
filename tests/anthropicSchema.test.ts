import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { toAnthropicSchema, restoreOmittedNulls } from '../src/llm/anthropicSchema.js';
import { DecisionResponseSchema } from '../src/agents/declarationOfCapital/decisionSchema.js';

// The 2026-09-01 prod incident: Anthropic 400 "19 parameters with type arrays
// or anyOf ... limit: 16" on the doc-collector decision schema. The adapter
// must send a schema with ZERO null-unions and reconstruct the omitted nulls
// on the way back.

// The decision form plus three null-unions it no longer has (a text, an enum, an object): the adapter must handle each kind.
const TestSchema = DecisionResponseSchema.extend({
  document_fetch_action: z.enum(['client_agreed', 'start_login', 'cancel']).nullable(),
  document_fetch_provider: z.string().nullable(),
  team_question: z.object({ question: z.string(), why: z.string(), evidence_message_id: z.string() }).nullable().optional(),
});
const decisionJsonSchema = zodToJsonSchema(TestSchema) as Record<string, unknown>;

/** Counts schema nodes Anthropic treats as union-typed (anyOf / type arrays). */
function countUnions(node: unknown): number {
  if (Array.isArray(node)) return node.reduce((sum: number, n) => sum + countUnions(n), 0);
  if (node === null || typeof node !== 'object') return 0;
  let count = 0;
  for (const [key, value] of Object.entries(node)) {
    if (key === 'anyOf' && Array.isArray(value)) count++;
    if (key === 'type' && Array.isArray(value)) count++;
    if (key === 'properties' && value && typeof value === 'object') {
      count += Object.values(value).reduce((sum: number, p) => sum + countUnions(p), 0);
      continue;
    }
    count += countUnions(value);
  }
  return count;
}

describe('toAnthropicSchema', () => {
  it('leaves no union-typed parameters in the decision schema', () => {
    const converted = toAnthropicSchema(decisionJsonSchema);
    assert.equal(countUnions(converted), 0);
  });

  it('drops nullable fields from required and keeps the non-null branch', () => {
    const converted = toAnthropicSchema(decisionJsonSchema) as Record<string, unknown>;
    const required = converted.required as string[];
    assert.deepEqual(required.sort(), ['collected_document_ids', 'matched_files', 'stated_costs', 'stated_vehicles']);
    const props = converted.properties as Record<string, Record<string, unknown>>;
    assert.equal(props.document_fetch_provider!.type, 'string');
    assert.deepEqual(props.document_fetch_action!.enum, ['client_agreed', 'start_login', 'cancel']);
    // Collapsed object union keeps its own shape and required list.
    assert.equal(props.team_question!.type, 'object');
    assert.deepEqual((props.team_question!.required as string[]).sort(), ['evidence_message_id', 'question', 'why']);
  });

  it('handles nested null-unions (instances[].description) and keeps additionalProperties:false', () => {
    const converted = toAnthropicSchema(decisionJsonSchema) as Record<string, unknown>;
    const props = converted.properties as Record<string, Record<string, unknown>>;
    const entry = (props.resolved_documents!.items as Record<string, unknown>);
    assert.equal(entry.additionalProperties, false);
    // instances/evidence were nullable members of the entry — no longer required.
    assert.deepEqual(entry.required, ['document_id', 'resolution']);
    const instanceItem = ((entry.properties as Record<string, Record<string, unknown>>).instances!
      .items as Record<string, unknown>);
    assert.deepEqual(instanceItem.required, ['name', 'already_provided', 'file_ids', 'paper_key', 'stated_cost', 'stated_vehicle']);
    assert.equal((instanceItem.properties as Record<string, Record<string, unknown>>).description!.type, 'string');
  });

  it('strips unsupported schema keywords but never field names', () => {
    const converted = toAnthropicSchema({
      type: 'object',
      properties: {
        pattern: { type: 'string', maxLength: 10 },
      },
      required: ['pattern'],
      $schema: 'http://json-schema.org/draft-07/schema#',
    }) as Record<string, unknown>;
    assert.equal(converted.$schema, undefined);
    const props = converted.properties as Record<string, Record<string, unknown>>;
    assert.deepEqual(props.pattern!, { type: 'string' });
  });
});

describe('restoreOmittedNulls', () => {
  it('restores an Anthropic answer with every nullable field omitted into a valid decision', () => {
    const answer = {
      collected_document_ids: ['doc-1'],
      matched_files: [],
      stated_costs: [],
      stated_vehicles: [],
    };
    const restored = restoreOmittedNulls(decisionJsonSchema, answer);
    const parsed = TestSchema.parse(restored);
    assert.equal(parsed.document_fetch_action, null);
    assert.equal(parsed.document_fetch_provider, null);
    assert.equal(parsed.resolved_documents, null);
    assert.equal(parsed.retired_documents, null);
  });

  it('restores nulls nested inside arrays and collapsed object unions', () => {
    const answer = {
      collected_document_ids: [],
      matched_files: [],
      stated_costs: [],
      stated_vehicles: [],
      resolved_documents: [
        {
          document_id: 'row-1',
          resolution: 'required',
          instances: [{ name: 'חשבון בנק לאומי', already_provided: false, file_ids: [], paper_key: '', stated_cost: { amount: 0, currency: '', message_id: '', quote: '' }, stated_vehicle: { manufacturer: '', model: '', production_year: 0, license_plate: '', purchase_cost: 0, currency: '', message_id: '', quote: '' } }],
        },
      ],
    };
    const parsed = TestSchema.parse(restoreOmittedNulls(decisionJsonSchema, answer));
    const entry = parsed.resolved_documents?.[0];
    assert.equal(entry?.evidence, null);
    assert.equal(entry?.instances?.[0]!.description, null);
    assert.equal(parsed.document_fetch_action, null);
    assert.equal(parsed.retired_documents, null);
  });

  it('leaves explicit values and explicit nulls untouched (Gemini-style answers pass through)', () => {
    const answer = {
      collected_document_ids: [],
      matched_files: [],
      stated_costs: [],
      stated_vehicles: [],
      document_fetch_action: null,
      document_fetch_provider: null,
      resolved_documents: null,
      added_instances: null,
      retired_documents: null,
      team_question: null,
    };
    assert.deepEqual(restoreOmittedNulls(decisionJsonSchema, answer), answer);
  });

  it('does not invent values for omitted non-nullable fields', () => {
    const answer = { stated_costs: [] };
    const restored = restoreOmittedNulls(decisionJsonSchema, answer) as Record<string, unknown>;
    assert.equal('collected_document_ids' in restored, false);
    assert.throws(() => TestSchema.parse(restored));
  });
});
