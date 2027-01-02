import { collectorAgentDefinition } from '../declarationOfCapital/collectorAgent.js';
import { FORMLESS_PROFILE } from './profile.js';

/**
 * The formless capital declaration collector (openspec
 * `capital-declaration-formless`): the engine, catalog and tools of the
 * declaration of capital, with no form. Every line of the list starts open and
 * the planner settles it by asking the client in the conversation, mixing its
 * questions with its document requests as it sees fit.
 */
export const capitalDeclarationFormlessAgent = collectorAgentDefinition(FORMLESS_PROFILE);
