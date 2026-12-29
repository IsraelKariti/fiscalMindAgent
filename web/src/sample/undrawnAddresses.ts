/**
 * The server addresses each permission with no picture opens, as the tab
 * "הרשאות בלי תמונה" of the page of a person shows them on its card.
 *
 * An address is written as the server route is: the method, then the path
 * with `:name` for a part that changes. `tests/undrawnAddresses.test.ts`
 * fails when a list here is not the routes the server guards with that key,
 * so a new data page or a moved route also changes this file.
 */
export const UNDRAWN_ADDRESSES: Readonly<Record<string, readonly string[]>> = {
  'data.usage': ['GET /api/admin/analysis-data/llm-calls'],
  'data.clients': ['GET /api/admin/analysis-data/agents', 'GET /api/admin/analysis-data/clients', 'GET /api/admin/analysis-data/messages'],
  'data.documents': ['GET /api/admin/analysis-data/documents', 'GET /api/admin/analysis-data/document-events', 'GET /api/admin/analysis-data/files'],
  'data.downloads': ['GET /api/admin/analysis-data/website-downloads'],
  'see.fetch_evidence': ['GET /api/admin/document-fetch/:sessionId/evidence', 'GET /api/admin/document-fetch/:sessionId/evidence/:seq/:part'],
  'ws.client.add': ['POST /api/agents/:agentId/clients'],
  'ws.client_sources.import': ['POST /api/agents/:agentId/client-sources/scan'],
  'wa.templates': ['POST /api/admin/wa-templates', 'DELETE /api/admin/wa-templates/:id'],
};
