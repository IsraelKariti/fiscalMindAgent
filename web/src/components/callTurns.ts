/**
 * A multi-turn LLM call, turn by turn (openspec `planner-answer-tools`, "The
 * trace shows tools and calls"): for every model turn, the query that turn
 * received and the answer it gave. Pure — built from what the call record
 * already stores (the prompt, the answer items with their turn and result, the
 * corrective note of the loop rule), so rows written before this view work too.
 */

/** One item of a tool-call answer: a call (with its turn and the result it was answered with) or the text the model wrote in a turn. */
export type AnswerItem = { kind: 'call'; name: string; args: unknown; turn?: number; result?: string } | { kind: 'text'; turn?: number; text: string };

/**
 * What a turn received on top of everything before it: the prompt (turn 1), the
 * results of the calls of the turn before, or the corrective note after a turn
 * without calls. A `text: null` is a row that did not store that text (an older
 * row: no result per call, no corrective note).
 */
export type TurnQuery =
  | { kind: 'prompt'; text: string }
  | { kind: 'results'; results: { name: string; text: string | null }[] }
  | { kind: 'note'; text: string | null };

export interface CallTurn {
  turn: number;
  query: TurnQuery;
  /** The calls and the text of this turn, in the stored order. */
  answer: AnswerItem[];
  /** True when a later turn received this turn's results (they show as that turn's query); false on the last turn. */
  resultsSent: boolean;
}

/**
 * The turns of a call. `turnCount` is the number of model turns the record
 * knows of from elsewhere (its per-turn usage); the answer items may name
 * fewer, since a turn that made no call and wrote no text leaves no item. An
 * item without a turn belongs to turn 1.
 */
export function callTurnsOf(prompt: string, items: readonly AnswerItem[], correctiveNote: string | null, turnCount = 0): CallTurn[] {
  const turnOf = (item: AnswerItem) => item.turn ?? 1;
  const total = Math.max(turnCount, 1, ...items.map(turnOf));
  const turns: CallTurn[] = [];
  for (let turn = 1; turn <= total; turn++) {
    const answer = items.filter((item) => turnOf(item) === turn);
    let query: TurnQuery;
    if (turn === 1) {
      query = { kind: 'prompt', text: prompt };
    } else {
      const before = turns[turn - 2]!.answer.flatMap((item) => (item.kind === 'call' ? [item] : []));
      query = before.length > 0 ? { kind: 'results', results: before.map((c) => ({ name: c.name, text: c.result ?? null })) } : { kind: 'note', text: correctiveNote };
    }
    turns.push({ turn, query, answer, resultsSent: turn < total });
  }
  return turns;
}
