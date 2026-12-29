// The drawn permissions of the message review, LLM calls, model testing and LLM
// stages tabs (openspec `visual-permissions`, task 4.5). See ../drawnPermissions.ts.
import type { DrawnPermission } from './types.js';

// One planner call of the test set, opened on its newest saved run (../fixtures/llm.ts):
// the run row, the "remove from the test set" button and the right / wrong
// buttons of a judge check are all on this page.
const TESTED_CALL = '#/compare/00000000-0000-4000-8000-0000000c0005/00000000-0000-4000-8000-0000000d0001';

export const LLM_DRAWN: Record<string, DrawnPermission> = {
  'screen.review': { hash: '#/review' },
  'review.approve': { hash: '#/review' },
  'review.regenerate': { hash: '#/review' },
  'review.pause_client': { hash: '#/review' },
  'screen.llm_calls': { hash: '#/llm-calls' },
  'screen.model_testing': { hash: '#/compare' },
  'model_testing.rerun': { hash: TESTED_CALL },
  'model_testing.remove': { hash: TESTED_CALL },
  'model_testing.judge': { hash: TESTED_CALL },
  'screen.llm_stages': { hash: '#/llm-stages' },
};
