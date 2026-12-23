import type { CodeCheckEntry } from '../codeCheckTypes.js';

/** The rules of decisionSchema.ts: what a tool call may say about the list, the evidence and the message. In the order the code runs them. */
export const PLANNER_SCHEMA_CHECKS: readonly CodeCheckEntry[] = [];
