import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { api, ApiError } from '../api';
import { useT } from '../i18n';
import { clientWorkspaceHash, parseClientHash } from './clientLink';

type Refusal = 'not_found' | 'no_permission' | 'deleted' | 'enter_failed';

/** What is known with no request: a hash that names no client, or a person who may not enter accounts. */
function refusedBeforeAsking(clientId: string | null, mayEnter: boolean): Refusal | null {
  if (clientId === null) return 'not_found';
  return mayEnter ? null : 'no_permission';
}

/**
 * What a client link (#/clients/:id, openspec `client-links`) opens: the
 * conversation of that client. The address holds the id of the client only, so
 * this page asks the server which accountant and which agent the client
 * belongs to, enters the account of that accountant by itself, and moves to
 * the address of the conversation inside it. The person presses nothing.
 *
 * - He already views as that accountant: no session starts, the address moves.
 * - He has no session, or views as another accountant: a view-as session of
 *   the accountant of the client starts (the same request as the button of the
 *   accountant's page, behind `view_as.start`, audited), then a full reload on
 *   the address of the conversation, so every view loads under that account.
 *
 * It starts nothing and shows one card for: an id that matches no client, a
 * person who may not enter accounts, a deleted client, and a start the server
 * refused. After the reload the address is the workspace address, not the
 * client link, so this page cannot start a session twice.
 *
 * Admin only: App mounts it for an admin (viewing as an accountant or not).
 * `mayEnter` = he holds `view_as.start`; without it no request is sent.
 */
export function ClientLinkPage({
  hash,
  viewingAsId,
  mayEnter,
  onClose,
}: {
  hash: string;
  /** The accountant the person views as now, or null. */
  viewingAsId: string | null;
  mayEnter: boolean;
  onClose: () => void;
}) {
  const { t } = useT();
  const clientId = parseClientHash(hash);
  const [refusal, setRefusal] = useState<Refusal | null>(() => refusedBeforeAsking(clientId, mayEnter));

  useEffect(() => {
    setRefusal(refusedBeforeAsking(clientId, mayEnter));
    if (!clientId || !mayEnter) return;
    let stale = false;
    void (async () => {
      try {
        const link = await api.adminGetClientLink(clientId);
        if (stale) return;
        if (link.deleted) {
          setRefusal('deleted');
          return;
        }
        const conversation = clientWorkspaceHash(link.accountant.email, link.agent.instanceId, link.clientId);
        if (viewingAsId === link.accountant.id) {
          // Replaces the client link in the history, so "back" does not return to it.
          window.location.replace(conversation);
          return;
        }
        try {
          await api.impersonate(link.accountant.id);
        } catch {
          if (!stale) setRefusal('enter_failed');
          return;
        }
        if (stale) return;
        window.history.replaceState(null, '', conversation);
        // Full reload so every view refetches under the entered account.
        window.location.reload();
      } catch (err) {
        if (stale) return;
        const status = err instanceof ApiError ? err.status : 0;
        setRefusal(status === 404 ? 'not_found' : status === 403 ? 'no_permission' : 'enter_failed');
      }
    })();
    return () => {
      stale = true;
    };
  }, [clientId, mayEnter, viewingAsId]);

  if (!refusal) return <div className="screen-center muted">{t.clientLinkEntering}</div>;

  const text: Record<Refusal, { title: string; hint: string }> = {
    not_found: { title: t.clientLinkNotFound, hint: t.clientLinkNotFoundHint },
    no_permission: { title: t.clientLinkNoPermission, hint: t.clientLinkNoPermissionHint },
    deleted: { title: t.clientLinkDeleted, hint: t.clientLinkDeletedHint },
    enter_failed: { title: t.clientLinkEnterFailed, hint: t.clientLinkEnterFailedHint },
  };

  return createPortal(
    <div className="modal-backdrop">
      <div className="card modal modal-confirm" role="alertdialog" aria-modal="true" aria-labelledby="client-link-title">
        <h2 id="client-link-title">{text[refusal].title}</h2>
        <p className="muted">{text[refusal].hint}</p>
        <div className="btn-row modal-actions">
          <button className="btn btn-primary" type="button" onClick={onClose} autoFocus>
            {t.stepBackToApp}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
