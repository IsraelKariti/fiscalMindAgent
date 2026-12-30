import { useCallback, useEffect, useState } from 'react';
import { parseHash, routeHash, type AdminRoute } from './routePaths';

export { ADMIN_TABS, firstAllowedTab, screenPermission, tabOf, AGENT_TYPE_TABS, checkHash, dashboardHash, documentHash, functionHash, judgmentHash, parseHash, routeHash, sectionHash, stageHash, toolHash } from './routePaths';
export type { AdminRoute, AdminTab, AgentTypeTab } from './routePaths';

export function useAdminRoute(): [AdminRoute, (route: AdminRoute) => void] {
  const [route, setRoute] = useState<AdminRoute>(() => parseHash(window.location.hash));

  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  const navigate = useCallback((next: AdminRoute) => {
    window.location.hash = routeHash(next);
  }, []);

  return [route, navigate];
}
