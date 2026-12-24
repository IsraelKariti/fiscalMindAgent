/**
 * validate_message_judge: the answer of the judge holds exactly one result for
 * every judgment of the list, and every result is one of the allowed values.
 * An answer that fails this check is not used at all: the message is sent as
 * if no judge ran, and the trace shows the warning.
 */
export function judgmentsComplete(
  keys: readonly string[],
  allowed: readonly string[],
  judgments: readonly { key: string; result: string }[],
): string | null {
  const missing = keys.filter((key) => !judgments.some((j) => j.key === key));
  if (missing.length > 0) return `the judge gave no result for: ${missing.join(', ')}`;
  const unknown = judgments.filter((j) => !keys.includes(j.key)).map((j) => j.key);
  if (unknown.length > 0) return `the judge answered a judgment that is not on the list: ${unknown.join(', ')}`;
  const twice = keys.filter((key) => judgments.filter((j) => j.key === key).length > 1);
  if (twice.length > 0) return `the judge gave more than one result for: ${twice.join(', ')}`;
  const bad = judgments.filter((j) => !allowed.includes(j.result)).map((j) => `${j.key}=${j.result}`);
  if (bad.length > 0) return `a result is not one of ${allowed.join(' / ')}: ${bad.join(', ')}`;
  return null;
}
