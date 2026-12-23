import type { CollectorProfile } from '../../shared/collectorProfileTypes.js';
import { isInstitutionBound } from '../catalog.js';

/**
 * Builds the value of {{holdings_types}} in the file_classification call: the
 * keys of the document types that one company always issues (a bank, a fund
 * manager, an insurer), read from the catalog of the agent type. The model
 * lists the accounts and the funds of a file only for these types. The code
 * check reads the same catalog mark, so the two cannot differ.
 */
export function institutionBoundTypeKeys(catalog: CollectorProfile['catalog']): string {
  return catalog
    .filter((t) => isInstitutionBound(t.key))
    .map((t) => `"${t.key}"`)
    .join(', ');
}
