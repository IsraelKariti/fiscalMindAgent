import { createContext, useContext, useMemo } from 'react';
import type { WorkspaceApi } from '../api';

/** The agent-scoped workspace API for the surrounding agent workspace (provided by Workspace). */
const WorkspaceApiContext = createContext<WorkspaceApi | null>(null);

export const WorkspaceApiProvider = WorkspaceApiContext.Provider;

export function useWorkspaceApi(): WorkspaceApi {
  const api = useContext(WorkspaceApiContext);
  if (!api) throw new Error('useWorkspaceApi must be used inside a WorkspaceApiProvider');
  return api;
}

/**
 * Refreshes the surrounding workspace's client list (the sidebar). Settings
 * panels that enroll clients (client-import "import now") call this so new
 * clients appear without a page reload. No-op outside a provider.
 */
const ClientsRefreshContext = createContext<() => void>(() => {});

export const ClientsRefreshProvider = ClientsRefreshContext.Provider;

export function useClientsRefresh(): () => void {
  return useContext(ClientsRefreshContext);
}

/**
 * Who is looking at the workspace. `isAdmin` is true only for an admin
 * impersonating an accountant (standalone shell); the accountant's own session
 * — and the monday embed — never set it. It only reveals admin-only UI (the
 * LLM trace in the conversation); the data behind it is served by admin-gated
 * endpoints, so a forged flag shows an empty, failing toggle and nothing else.
 * `readOnly` is true for a staff viewer (openspec `accountant-staff-access`):
 * an employee in the accountant's workspace who may only drive conversations
 * (pause / resume / send now / retry); every other action control hides, and
 * the server refuses the other writes regardless.
 */
export interface ViewerValue {
  isAdmin: boolean;
  readOnly: boolean;
  /**
   * The permissions of a limited admin (openspec `granular-permissions`), in
   * the admin panel and in a workspace he views as an accountant. Absent for
   * everyone else: a full admin, an accountant, a staff viewer, and a limited
   * admin in his own workspace are not limited by permissions.
   */
  permissions?: ReadonlySet<string>;
}

export interface Viewer extends ViewerValue {
  /** True for a limited admin where his permissions apply. */
  limited: boolean;
  /**
   * Whether the viewer may use the thing a permission names: a screen, a tab,
   * a list, a control. A screen shows the thing, and sends its request, only
   * when this is true. The server checks the same permission regardless.
   */
  can: (key: string) => boolean;
  /** True when the viewer holds at least one of the permissions: for a request that several screens share. */
  canAny: (...keys: string[]) => boolean;
}

const ViewerContext = createContext<ViewerValue>({ isAdmin: false, readOnly: false });

export const ViewerProvider = ViewerContext.Provider;

export function useViewer(): Viewer {
  const value = useContext(ViewerContext);
  return useMemo(() => {
    const held = value.permissions;
    const can = (key: string): boolean => held == null || held.has(key);
    return { ...value, limited: held != null, can, canAny: (...keys: string[]) => keys.some(can) };
  }, [value]);
}
