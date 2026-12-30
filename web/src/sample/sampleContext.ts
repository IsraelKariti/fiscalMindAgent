import { createContext, useContext, useEffect } from 'react';

/**
 * The state of the sample of the app (openspec `visual-permissions`, capability
 * `permission-sample-app`): the copy of the app with fictional data that the
 * page of a person shows in a frame. Present only inside that frame. In the
 * normal app the context is null, and a `Gate` shows or hides its children by
 * the viewer's permissions as before.
 *
 * This file holds no fictional data, so the normal app can import it.
 */
export interface SampleState {
  /** The permissions the person of the page holds. */
  held: ReadonlySet<string>;
  /** A full admin holds every permission, and no press changes anything. */
  fullAdmin: boolean;
  /** False for a viewer who may not change the person's access: the marks show, no press changes anything. */
  editable: boolean;
  /** The Hebrew name of each permission, from the list of the server. */
  names: Readonly<Record<string, string>>;
  /** The permission the bar above the sample speaks of because its part was pressed; null when the bar speaks of the open tab. */
  picked: string | null;
  /** A part of the sample was pressed: the bar of the page now speaks of its permission. Null: a tab was pressed, the bar speaks of the open tab again. A press never gives or takes a permission. */
  pick: (key: string | null) => void;
  /** The permission under the pointer; null when the pointer left it. */
  hover: (key: string | null) => void;
  /** The permission under keyboard focus; null when the focus left it. */
  focus: (key: string | null) => void;
  /** The fictional page the screen of a dashboard shows in the sample: the sample asks the server for no page (openspec `admin-dashboards`). */
  dashboardPage?: string;
  /** A screen of the account says which of its tabs is open (the permission of the tab), or null when it closes. */
  openTab: (permission: string | null) => void;
}

export const SampleContext = createContext<SampleState | null>(null);

export function useSample(): SampleState | null {
  return useContext(SampleContext);
}

/**
 * Tells the sample which tab of a client or of the account settings is open,
 * so the bar above the sample names its permission. Does nothing in the normal
 * app.
 */
export function useSampleOpenTab(permission: string | null | undefined): void {
  const openTab = useSample()?.openTab;
  useEffect(() => {
    if (!openTab || !permission) return;
    openTab(permission);
    return () => openTab(null);
  }, [openTab, permission]);
}
