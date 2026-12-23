import type { CollectorProfile } from '../../shared/collectorProfileTypes.js';
import { isEmployerBound } from '../catalog.js';

/**
 * Builds the value of {{employer_types}} in the file_classification call: the
 * keys of the document types of a fund that is opened per employer, read from
 * the catalog of the agent type. The model reads the employer name of a file
 * only for these types.
 */
export function employerBoundTypeKeys(catalog: CollectorProfile['catalog']): string {
  return catalog
    .filter((t) => isEmployerBound(t.key))
    .map((t) => `"${t.key}"`)
    .join(', ');
}
