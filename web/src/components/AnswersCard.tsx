import { useEffect, useState } from 'react';
import type { ClientAnswer, Message } from '../api';
import { useWorkspaceApi } from '../agents/ApiContext';
import { formatTimestamp } from '../format';
import { useT } from '../i18n';
import { answersSummary, isAnswered } from './answersSummary';

/**
 * The answers tab of an agent that asks its intake questions in the chat
 * (openspec `client-answers-tab`): one card per predefined question, in the
 * agent's fixed order, with the answer the agent recorded, the client's own
 * words and when — or "not answered yet". Read only, text only: the answer
 * and the quote come from client-typed text, so they render as escaped text
 * with their line breaks (no markdown, no link detection). The list is read
 * again whenever the conversation changes, so a new answer shows up without a
 * reload.
 */
export function AnswersCard({ clientId, messages, focusMessage }: { clientId: string; messages: readonly Message[]; focusMessage: (messageId: string) => void }) {
  const { t } = useT();
  const api = useWorkspaceApi();
  const [answers, setAnswers] = useState<ClientAnswer[] | null>(null);
  const [failed, setFailed] = useState(false);
  // The conversation's length and newest message: a change means the agent may have recorded an answer.
  const conversationMark = `${messages.length}:${messages[messages.length - 1]?.id ?? ''}`;

  useEffect(() => {
    let cancelled = false;
    api
      .getClientAnswers(clientId)
      .then((res) => {
        if (cancelled) return;
        setAnswers(res.answers);
        setFailed(false);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [api, clientId, conversationMark]);

  const summary = answersSummary(answers ?? []);
  const inConversation = new Set(messages.map((e) => e.id));

  return (
    <section className="card panel">
      <div className="panel-header">
        <h3>{t.answersTitle}</h3>
        {answers && answers.length > 0 && <span className="badge badge-neutral">{t.answersCount(summary.answered, summary.total)}</span>}
      </div>
      <div className="panel-body">
        {failed && answers === null ? (
          <p className="muted">{t.answersLoadFailed}</p>
        ) : answers === null ? (
          <p className="muted">{t.loading}</p>
        ) : (
          <ol className="questionnaire-list">
            {answers.map((item) => (
              <li key={item.key} className={`questionnaire-card${isAnswered(item) ? '' : ' answer-card-open'}`}>
                <div className="questionnaire-question">{item.question}</div>
                {isAnswered(item) ? (
                  <>
                    <div className="questionnaire-answer">{item.answer}</div>
                    {item.quote && <div className="answer-quote">“{item.quote}”</div>}
                    <div className="answer-meta">
                      {item.answeredAt && <span className="muted">{formatTimestamp(item.answeredAt)}</span>}
                      {item.messageId && inConversation.has(item.messageId) && (
                        <button type="button" className="doc-evidence-link" onClick={() => focusMessage(item.messageId!)}>
                          {t.answersShowMessage}
                        </button>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="muted">{t.answersNotAnswered}</div>
                )}
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
