import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { api, type AgentTypeDocumentReader, type AgentTypeDocumentType, type AgentTypeDocuments as AgentTypeDocumentsData } from '../../api';
import { useT } from '../../i18n';
import { CopyButton } from '../CopyButton';
import { MarkdownPane } from '../MarkdownPane';
import { CopyLink, FoldCard } from './AdminAgentType';
import { documentHash, stageHash } from './route';

interface Props {
  agentType: string;
  /** The card the address names (`#/agents/<agentType>/documents/<typeKey>`): opened, scrolled into view and marked. */
  typeKey?: string;
}

/** A short text of the catalog as it is written: a `{{name}}` variable stays visible and highlighted. */
function withVariables(text: string): ReactNode[] {
  return text.split(/(\{\{\s*[a-z_]+\s*\}\})/g).map((piece, i) =>
    i % 2 === 1 ? (
      <mark key={i} className="llm-placeholder" dir="ltr">
        {piece}
      </mark>
    ) : (
      piece
    ),
  );
}

/** A key as the code and the database write it. */
function Key({ value }: { value: string }) {
  return (
    <span className="badge badge-neutral mono" dir="ltr">
      {value}
    </span>
  );
}

/** The full instructions of the file check, as the code writes them, with a copy control. */
function Instructions({ text }: { text: string }) {
  const { t } = useT();
  return (
    <div className="llm-pane-wrap llm-pane-copy-left">
      <CopyButton text={text} title={t.agentTypeDocumentCopyPrompt} />
      {/* The text is what the model receives; the per-item {{variables}} stay visible and highlighted. */}
      <MarkdownPane tone="system" text={text} highlightPlaceholders />
    </div>
  );
}

/**
 * Under a catalog text, everything that reads it (openspec `admin-agent-type-page`, "A catalog text names who reads it"):
 * every stage that gets the text from the catalog, as a link to its card on the stages tab, with the variable or the
 * input section that carries the text; every code step that copies the text into a list item; and a note when the
 * file check instructions of the type hold a fixed copy of the text.
 */
function Readers({ agentType, text, label, readers, fixedCopy }: { agentType: string; text: string; label?: string; readers: AgentTypeDocumentReader[]; fixedCopy?: boolean }) {
  const { t } = useT();
  return (
    <div className="agent-type-readers" data-readers={text}>
      <span className="agent-type-readers-label">{label ?? t.agentTypeDocumentReaders}:</span>
      {readers.length === 0 && !fixedCopy && <span data-readers-none>{t.agentTypeDocumentNoReaders}</span>}
      {readers.map((reader, i) =>
        reader.kind === 'stage' ? (
          <span key={i} className="agent-type-reader" data-reader={`${reader.purpose} ${reader.via}`}>
            <a className="agent-type-place" href={stageHash(agentType, reader.purpose)}>
              {reader.name}
            </a>
            {reader.via.startsWith('{{') ? (
              <mark className="llm-placeholder" dir="ltr">
                {reader.via}
              </mark>
            ) : (
              <span>
                {t.agentTypeDocumentReaderSection}{' '}
                <span className="mono" dir="ltr">
                  {reader.via}
                </span>
              </span>
            )}
          </span>
        ) : (
          <span key={i} className="agent-type-reader" data-reader="code">
            {reader.label}
          </span>
        ),
      )}
      {fixedCopy && (
        <span className="agent-type-readers-note" data-readers-fixed-copy>
          {t.agentTypeDocumentFixedCopy}
        </span>
      )}
    </div>
  );
}

/** The open body of one document type card: every text the models are told about the type, each with who reads it. A part the type does not have is left out. */
function TypeBody({ agentType, type, readers }: { agentType: string; type: AgentTypeDocumentType; readers: AgentTypeDocumentsData['readers'] }) {
  const { t } = useT();
  return (
    <>
      <dl className="agent-type-facts">
        <dt>{t.agentTypeDocumentItemName}</dt>
        <dd>
          {withVariables(type.itemName)}
          <Readers agentType={agentType} text="itemName" readers={readers.itemName} />
        </dd>
        <dt>{t.agentTypeDocumentDescription}</dt>
        <dd>
          {withVariables(type.description)}
          <Readers agentType={agentType} text="description" readers={readers.description} fixedCopy={type.fixedCopy.description} />
        </dd>
        {type.hint && (
          <>
            <dt>{t.agentTypeDocumentHint}</dt>
            <dd data-document-hint>
              {withVariables(type.hint)}
              <Readers agentType={agentType} text="hint" readers={readers.hint} fixedCopy={type.fixedCopy.hint} />
            </dd>
          </>
        )}
      </dl>

      {type.papers.length > 0 && (
        <div className="agent-type-parts agent-type-block-list" data-document-papers>
          <div className="agent-type-parts-bar">
            <span className="agent-type-parts-title">
              {t.agentTypeDocumentPapers}
              <span className="agent-type-count">{type.papers.length}</span>
            </span>
          </div>
          <div className="agent-type-papers-readers">
            <Readers agentType={agentType} text="papers" label={t.agentTypeDocumentPapersReaders} readers={readers.papers} />
          </div>
          <div className="agent-type-parts-list">
            {type.papers.map((paper) => (
              <div key={paper.key} className="agent-type-part agent-type-part-plain" data-document-paper={paper.key}>
                <div className="agent-type-part-split">
                  <span className="agent-type-doc-row-title">{paper.name}</span>
                  <span className="muted mono" dir="ltr">
                    {paper.key}
                  </span>
                </div>
                {paper.hint && <div className="muted agent-type-doc-row-note">{withVariables(paper.hint)}</div>}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="agent-type-block-list" data-document-prompt={type.prompt === null ? 'shared' : 'own'}>
        <div className="agent-type-parts-bar">
          <span className="agent-type-parts-title">{t.agentTypeDocumentPrompt}</span>
        </div>
        {type.prompt === null ? (
          <p className="agent-type-doc-shared-note">
            {t.agentTypeDocumentUsesShared}{' '}
            <a className="agent-type-place" href={documentHash(agentType, 'generic')} data-shared-link>
              {t.agentTypeDocumentSharedLink}
            </a>
          </p>
        ) : (
          <>
            <p className="muted agent-type-note">{t.agentTypeDocumentPromptNote}</p>
            <Instructions text={type.prompt} />
          </>
        )}
      </div>

      {type.fields.length > 0 && (
        <div className="agent-type-parts agent-type-block-list" data-document-fields>
          <div className="agent-type-parts-bar">
            <span className="agent-type-parts-title">
              {t.agentTypeDocumentFields}
              <span className="agent-type-count">{type.fields.length}</span>
            </span>
          </div>
          <div className="agent-type-parts-list">
            {type.fields.map((field) => (
              <div key={field.key} className="agent-type-part agent-type-part-plain" data-document-field={field.key}>
                <div className="agent-type-part-split">
                  <span className="agent-type-doc-row-title">{field.label}</span>
                  <span className="muted mono" dir="ltr">
                    {field.key}
                  </span>
                </div>
                <div className="muted agent-type-doc-row-note">
                  {t.agentTypeDocumentFieldKinds[field.kind] ?? field.kind}
                  {' · '}
                  {field.required ? t.agentTypeDocumentFieldRequired : t.agentTypeDocumentFieldOptional}
                  {field.min !== undefined && (
                    <>
                      {' · '}
                      {t.agentTypeDocumentFieldMin}: <span dir="ltr">{field.min}</span>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

/**
 * The documents tab of the agent type screen (openspec `admin-agent-type-page`,
 * "The screen has a documents tab"): what the models are told about each
 * document type of this agent type. One card per type of the catalog, in
 * catalog order, then one card for the shared instructions of the file check.
 * A card shows the catalog texts of the type, the full instructions of its
 * file_content_extraction call and its own fields. Every card has its own
 * address. Served from the catalog and the document type modules the file
 * check itself reads, so it cannot drift from the code. Read-only.
 */
export function AgentTypeDocuments({ agentType, typeKey }: Props) {
  const { t } = useT();
  const [documents, setDocuments] = useState<AgentTypeDocumentsData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setDocuments(null);
    setFailed(false);
    api
      .adminGetAgentTypeDocuments(agentType)
      .then((d) => {
        if (!cancelled) setDocuments(d);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [agentType]);

  // The card the address names: known once the document types are loaded.
  const known = Boolean(typeKey && documents && (documents.shared.key === typeKey || documents.types.some((type) => type.key === typeKey)));
  const linkedKey = known ? typeKey : undefined;
  // Scroll to it after the card has opened (its own effect runs first: children before parents).
  useEffect(() => {
    if (!linkedKey) return;
    const frame = requestAnimationFrame(() => {
      document.querySelector(`[data-section-id="${CSS.escape(linkedKey)}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
    return () => cancelAnimationFrame(frame);
  }, [linkedKey, documents]);

  if (!documents) {
    return (
      <>
        <p className="muted agent-type-intro">{t.agentTypeDocumentsIntro}</p>
        {failed ? <div className="error-banner">{t.agentTypeDocumentsLoadFailed}</div> : <p className="muted">{t.loading}</p>}
      </>
    );
  }

  /** The top of a card: the name, the key, and the copy-link control of its address. */
  const head = (name: string, key: string) => (
    <>
      <h4>{name}</h4>
      <Key value={key} />
      <CopyLink hash={documentHash(agentType, key)} id={key} />
    </>
  );

  return (
    <>
      <p className="muted agent-type-intro">{t.agentTypeDocumentsIntro}</p>

      {typeKey && !known && (
        <div className="error-banner" data-document-not-found>
          {t.agentTypeDocumentNotFound}{' '}
          <span className="mono" dir="ltr">
            {typeKey}
          </span>
        </div>
      )}

      {/* The variables of the texts below, explained once. */}
      <section className="card agent-type-doc-variables" data-document-variables>
        <h3>{t.agentTypeDocumentsVariablesTitle}</h3>
        <p className="muted">{t.agentTypeDocumentsVariablesDesc}</p>
        <dl className="agent-type-facts">
          {documents.variables.map((variable) => (
            <Fragment key={variable.name}>
              <dt data-variable={variable.name}>
                <mark className="llm-placeholder" dir="ltr">{`{{${variable.name}}}`}</mark>
              </dt>
              <dd>{variable.meaning}</dd>
            </Fragment>
          ))}
        </dl>
      </section>

      <div className="agent-type-doc-list">
        {documents.types.map((type) => (
          <div key={type.key} data-document-type={type.key}>
            <FoldCard head={head(type.name, type.key)} sectionId={type.key} linked={type.key === linkedKey} openNow={type.key === linkedKey}>
              <TypeBody agentType={agentType} type={type} readers={documents.readers} />
            </FoldCard>
          </div>
        ))}
        {/* The shared instructions: a list item with no catalog type, and a type with no instructions of its own. */}
        <div data-document-type={documents.shared.key}>
          <FoldCard
            head={head(t.agentTypeDocumentSharedName, documents.shared.key)}
            note={t.agentTypeDocumentSharedNote}
            sectionId={documents.shared.key}
            linked={documents.shared.key === linkedKey}
            openNow={documents.shared.key === linkedKey}
          >
            <Instructions text={documents.shared.prompt} />
          </FoldCard>
        </div>
      </div>
    </>
  );
}
