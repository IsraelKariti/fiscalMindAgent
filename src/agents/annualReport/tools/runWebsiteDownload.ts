import { z } from 'zod';
import { judgeDocumentFetch } from '../../declarationOfCapital/decisionJudge.js';
import { DOCUMENT_FETCH_ACTIONS } from '../../declarationOfCapital/decisionTools.js';
import { toAction, type StandaloneTool } from './types.js';

/** One step of a website download (openspec `document-fetch`); it takes effect with the run's message. */
export const runWebsiteDownload: StandaloneTool = {
  name: 'run_website_download_step',
  doesHe: 'מבצע צעד אחד בהורדת מסמכים מאתר אחד: הלקוח הסכים, התחלת כניסה, או ביטול.',
  sharedName: 'document_fetch',
  endsRun: false,
  description:
    "One step of a document download from one website (see the WEBSITE DOWNLOADS section for the actions allowed now). It takes effect together with this run's message, so call it in a step before the message.",
  params: z
    .object({
      action: z.enum(DOCUMENT_FETCH_ACTIONS),
      provider: z.string().describe('The provider id of a WEBSITE DOWNLOADS section.'),
      document_keys: z.array(z.string()).describe("The provider's document-type keys the client agreed to; [] = all pending."),
    })
    .strict(),
  check: (call, view) => toAction(judgeDocumentFetch(call, view.ctx, view.state), (decision) => ({ kind: 'website_download', decision })),
};
