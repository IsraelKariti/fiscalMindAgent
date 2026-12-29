// Every fictional answer of the sample of the app (openspec `visual-permissions`,
// design decision 4): one file per group of screens. The first fixture whose
// path fits a request answers it, so the files of the screens come before the
// shell. A request with no fixture is answered 404, and the screen shows its
// own empty or error state.
import type { Fixture } from '../sampleTransport';
import { ACCOUNTANTS_FIXTURES } from './accountants';
import { SHELL_FIXTURES } from './shell';

export const FIXTURES: Fixture[] = [...ACCOUNTANTS_FIXTURES, ...SHELL_FIXTURES];
