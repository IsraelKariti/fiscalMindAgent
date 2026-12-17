import { useEffect, useState } from 'react';
import type { ClientAnswer, Message, QuestionnaireState } from '../api';
import { useWorkspaceApi } from '../agents/ApiContext';
import { formatTimestamp } from '../format';
import { useT } from '../i18n';
import { answersSummary, groupAnswers, isAnswered } from './answersSummary';

/**
 * The answers tab of an agent that asks its intake questions in the chat
 * (openspec `client-answers-tab`): one card per question asked of this client,
 * in the agent's fixed order, its follow-up questions inside it. Each shows the
 * chosen answers, what the client added, the client's own words when the agent
 * read the answer from them, and how and when it was given — or "not answered
 * yet". The header counts the answers, says where the questionnaire stands and,
 * from the first answer on, offers the questionnaire as a PDF file.
 * Read only, text only: answers and quotes come from client-typed text, so
 * they render as escaped text with their line breaks (no markdown, no link
 * detection). The list is read again whenever the conversation changes, so a
 * new answer shows up without a reload.
 */
export function AnswersCard({ clientId, messages, focusMessage }: { clientId: string; messages: readonly Message[]; focusMessage: (messageId: string) => void }) {
  const { t } = useT();
  const api = useWorkspaceApi();
  const [answers, setAnswers] = useState<ClientAnswer[] | null>(null);
  const [questionnaire, setQuestionnaire] = useState<QuestionnaireState | null>(null);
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
        setQuestionnaire(res.questionnaire);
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
  const showMessage = (messageId: string | null): (() => void) | null => (messageId && inConversation.has(messageId) ? () => focusMessage(messageId) : null);

  return (
    <section className="card panel">
      <div className="panel-header">
        <h3>{t.answersTitle}</h3>
        {answers && answers.length > 0 && questionnaire && (
          <div className="answers-badges">
            <span className={`badge ${questionnaire.status === 'approved' ? 'badge-success' : 'badge-neutral'}`}>
              {questionnaire.approvedAt ? t.answersApprovedAt(formatTimestamp(questionnaire.approvedAt)) : t.answersStatus[questionnaire.status]}
            </span>
            <span className="badge badge-neutral">{t.answersCount(summary.answered, summary.total)}</span>
            {summary.answered > 0 && (
              <button
                className="btn btn-ghost btn-small"
                type="button"
                title={t.answersDownloadPdfTitle}
                onClick={async () => window.location.assign(await api.answersPdfUrl(clientId))}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>{' '}
                {t.answersDownloadPdf}
              </button>
            )}
          </div>
        )}
      </div>
      <div className="panel-body">
        {failed && answers === null ? (
          <p className="muted">{t.answersLoadFailed}</p>
        ) : answers === null ? (
          <p className="muted">{t.loading}</p>
        ) : (
          <ol className="questionnaire-list">
            {groupAnswers(answers).map(({ main, followUps }) => (
              <li key={main.key} className={`questionnaire-card${isAnswered(main) ? '' : ' answer-card-open'}`}>
                <AnswerBody item={main} showMessage={showMessage} />
                {followUps.length > 0 && (
                  <ol className="answer-follow-ups">
                    {followUps.map((item) => (
                      <li key={item.key}>
                        <AnswerBody item={item} showMessage={showMessage} />
                      </li>
                    ))}
                  </ol>
                )}
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}

/** One question with its answer. `showMessage` gives the jump to the answer's message, or null when the conversation does not hold it. */
function AnswerBody({ item, showMessage }: { item: ClientAnswer; showMessage: (messageId: string | null) => (() => void) | null }) {
  const { t } = useT();
  const jump = showMessage(item.messageId);
  // An answer from before the questions had options holds only its text.
  const text = item.freeText || (item.options.length === 0 ? item.answer : '');
  return (
    <>
      <div className="questionnaire-question">{item.question}</div>
      {isAnswered(item) ? (
        <>
          {item.options.length > 0 && (
            <ul className="answer-chips">
              {item.options.map((option) => (
                <li key={option} className="answer-chip">{option}</li>
              ))}
            </ul>
          )}
          {text && <div className="questionnaire-answer">{text}</div>}
          {item.quote && <div className="answer-quote">“{item.quote}”</div>}
          <div className="answer-meta">
            {item.source && <span className="muted">{item.source === 'tap' ? t.answersByTap : t.answersFromText}</span>}
            {item.answeredAt && <span className="muted">{formatTimestamp(item.answeredAt)}</span>}
            {jump && (
              <button type="button" className="doc-evidence-link" onClick={jump}>
                {t.answersShowMessage}
              </button>
            )}
          </div>
        </>
      ) : (
        <div className="muted">{t.answersNotAnswered}</div>
      )}
    </>
  );
}
