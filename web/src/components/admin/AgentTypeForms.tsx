import { useEffect, useState } from 'react';
import { useViewer } from '../../agents/ApiContext';
import { Gate } from '../../agents/Gate';
import { api, ApiError, type QuestionForm } from '../../api';
import { useT } from '../../i18n';
import { CopyButton } from '../CopyButton';

interface Props {
  agentType: string;
}

/**
 * The forms tab of the agent type screen (openspec `whatsapp-question-forms`):
 * one card per WhatsApp form, with the questions that open it, its options, the
 * definition to paste in WhatsApp Manager, and its id under every WhatsApp
 * Business Account in use. A question with no registered form, or with one whose
 * options changed, goes out as a text with numbered answers.
 */
export function AgentTypeForms({ agentType }: Props) {
  const { t } = useT();
  const [forms, setForms] = useState<QuestionForm[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setForms(null);
    setFailed(false);
    api
      .adminGetQuestionForms(agentType)
      .then((res) => {
        if (!cancelled) setForms(res.forms);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [agentType]);

  if (!forms) {
    return <section className="card">{failed ? <div className="error-banner">{t.questionFormsLoadFailed}</div> : <p className="muted">{t.loading}</p>}</section>;
  }

  return (
    <>
      <section className="card">
        <h3>{t.questionFormsTitle}</h3>
        <p className="muted">{t.questionFormsDesc}</p>
      </section>
      {forms.map((form) => (
        <section className="card" key={form.formKey} data-form={form.formKey}>
          <div className="card-title-row">
            <h3>{t.questionFormNames[form.formKey] ?? form.formKey}</h3>
            <CopyButton text={form.definition} label={t.questionFormCopy} />
          </div>
          {form.questions.map((question) => (
            <p className="muted" key={question}>
              {question}
            </p>
          ))}
          <ul className="answer-chips">
            {form.options.map((option) => (
              <li key={option} className="answer-chip">
                {option}
              </li>
            ))}
          </ul>
          {form.accounts.length === 0 && <p className="muted">{t.questionFormNoAccounts}</p>}
          <div className="question-form-accounts">
            {form.accounts.map((account) => (
              <FormAccount key={account.wabaId} agentType={agentType} formKey={form.formKey} account={account} onSaved={setForms} />
            ))}
          </div>
        </section>
      ))}
    </>
  );
}

/** The id of one form under one business account: what is registered, and a field to change it. An empty field removes it. */
function FormAccount({
  agentType,
  formKey,
  account,
  onSaved,
}: {
  agentType: string;
  formKey: string;
  account: QuestionForm['accounts'][number];
  onSaved: (forms: QuestionForm[]) => void;
}) {
  const { t } = useT();
  const canChange = useViewer().can('agent_types.forms');
  const [value, setValue] = useState(account.flowId ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = value.trim();
  // The same id may be saved again once the form was updated in WhatsApp Manager.
  const canSave = !saving && (id !== (account.flowId ?? '') || (account.flowId !== null && !account.upToDate));

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      onSaved((await api.adminSetQuestionForm(agentType, formKey, account.wabaId, id === '' ? null : id)).forms);
    } catch (err) {
      setError(err instanceof ApiError && err.status === 400 ? t.questionFormIdInvalid : t.questionFormSaveFailed);
    } finally {
      setSaving(false);
    }
  };

  const status = account.flowId === null ? 'none' : account.upToDate ? 'ready' : 'outdated';
  return (
    <form
      className="question-form-account"
      data-waba={account.wabaId}
      onSubmit={(e) => {
        e.preventDefault();
        if (canSave) void save();
      }}
    >
      <div className="card-title-row">
        <strong>{account.owner ?? t.questionFormPlatformAccount}</strong>
        <span className={`badge ${status === 'ready' ? 'badge-success' : status === 'outdated' ? 'badge-warning' : 'badge-neutral'}`}>{t.questionFormStatus[status]}</span>
      </div>
      <label>
        <span>{t.questionFormIdLabel}</span>
        <Gate permission="agent_types.forms" shownAlways>
        <span className="question-form-id" title={canChange ? undefined : t.limitedAccessMarkTitle}>
          <input type="text" inputMode="numeric" dir="ltr" value={value} disabled={saving || !canChange} onChange={(e) => setValue(e.target.value)} />
          {canChange && (
            <button type="submit" className="btn btn-primary" disabled={!canSave}>
              {saving ? t.saving : t.questionFormSave}
            </button>
          )}
        </span>
        </Gate>
      </label>
      {error && <div className="error-banner">{error}</div>}
    </form>
  );
}
