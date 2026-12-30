// Every fictional answer of the sample of the app (openspec `visual-permissions`,
// design decision 4): one file per group of screens. The first fixture whose
// path fits a request answers it, so the files of the screens come before the
// shell. A request with no fixture is answered 404, and the screen shows its
// own empty or error state.
import type { Fixture } from '../sampleTransport';
import { ACCOUNTANTS_FIXTURES } from './accountants';
import { OVERVIEW_FIXTURES } from './overview';
import { DASHBOARDS_FIXTURES } from './dashboards';
import { AGENT_TYPES_FIXTURES } from './agentTypes';
import { MONITORING_FIXTURES } from './monitoring';
import { LLM_FIXTURES } from './llm';
import { SETTINGS_FIXTURES } from './settings';
import { WORKSPACE_FIXTURES } from './workspace';
import { CLIENT_FIXTURES } from './client';
import { ACCOUNT_SETTINGS_FIXTURES } from './accountSettings';
import { SHELL_FIXTURES } from './shell';

export const FIXTURES: Fixture[] = [
  ...ACCOUNTANTS_FIXTURES,
  ...OVERVIEW_FIXTURES,
  ...DASHBOARDS_FIXTURES,
  ...AGENT_TYPES_FIXTURES,
  ...MONITORING_FIXTURES,
  ...LLM_FIXTURES,
  ...SETTINGS_FIXTURES,
  ...WORKSPACE_FIXTURES,
  ...CLIENT_FIXTURES,
  ...ACCOUNT_SETTINGS_FIXTURES,
  ...SHELL_FIXTURES,
];
