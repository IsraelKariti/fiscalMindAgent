/**
 * Creates the three reusable Twilio contents the annual report questionnaire is
 * sent with (openspec `questionnaire-conversation`): two buttons, a list of
 * four rows, and a WhatsApp form. Every text and id is a variable, so three
 * contents serve all the questions. They are sent only inside an open 24h
 * window, so none of them needs an approval. Safe to run again: a content that
 * already exists under its name is found, not created twice. Prints the SIDs;
 * a migration seeds them (wa_question_contents).
 *
 *   npx tsx scripts/createQuestionContents.ts
 */
import { twilioClient } from '../src/twilio/client.js';

/** The sample values only document the content in Twilio; every send passes its own. */
const CONTENTS = [
  {
    friendlyName: 'questionnaire_two_buttons',
    variables: { '1': 'היו לך הכנסות משכר דירה?', '2': 'כן', '3': 'q:rent_income:yes', '4': 'לא', '5': 'q:rent_income:no' },
    types: {
      'twilio/quick-reply': {
        body: '{{1}}',
        actions: [
          { type: 'QUICK_REPLY', title: '{{2}}', id: '{{3}}' },
          { type: 'QUICK_REPLY', title: '{{4}}', id: '{{5}}' },
        ],
      },
    },
  },
  {
    friendlyName: 'questionnaire_list_of_four',
    variables: {
      '1': 'כמה דירות השכרת?',
      '2': 'בחירת תשובה',
      '3': '1',
      '4': 'q:rented_apartments:one',
      '5': '2',
      '6': 'q:rented_apartments:two',
      '7': '3',
      '8': 'q:rented_apartments:three',
      '9': '4 ומעלה',
      '10': 'q:rented_apartments:four_or_more',
    },
    types: {
      'twilio/list-picker': {
        body: '{{1}}',
        button: '{{2}}',
        items: [
          { item: '{{3}}', id: '{{4}}' },
          { item: '{{5}}', id: '{{6}}' },
          { item: '{{7}}', id: '{{8}}' },
          { item: '{{9}}', id: '{{10}}' },
        ],
      },
    },
  },
  {
    friendlyName: 'questionnaire_form',
    variables: { '1': 'קיבלת גמלה מביטוח לאומי?', '2': '1234567890', '3': 'q:ni_benefits' },
    types: {
      'whatsapp/flows': {
        body: '{{1}}',
        button_text: 'בחירת תשובות',
        flow_id: '{{2}}',
        flow_token: '{{3}}',
        // Every form has one screen, under this id (questionFormDefinition).
        flow_first_page_id: 'CHOICES',
      },
    },
  },
];

const client = twilioClient();
const existing = new Map((await client.content.v1.contents.list()).map((c) => [c.friendlyName, c.sid]));
let failed = false;
for (const content of CONTENTS) {
  const found = existing.get(content.friendlyName);
  if (found) {
    console.log(`${content.friendlyName}  ${found}  (exists)`);
    continue;
  }
  try {
    const { sid } = await createContent({
      friendly_name: content.friendlyName,
      language: 'he',
      variables: content.variables,
      types: content.types,
    });
    console.log(`${content.friendlyName}  ${sid}  (created)`);
  } catch (err) {
    failed = true;
    console.error(`${content.friendlyName}  NOT CREATED: ${err instanceof Error ? err.message : String(err)}`);
  }
}
process.exitCode = failed ? 1 : 0;

/** A raw request: the SDK's content types do not know `whatsapp/flows`. */
async function createContent(body: Record<string, unknown>): Promise<{ sid: string }> {
  const res = await client.request({
    method: 'post',
    uri: 'https://content.twilio.com/v1/Content',
    headers: { 'Content-Type': 'application/json' },
    data: body,
  });
  const parsed = (typeof res.body === 'string' ? JSON.parse(res.body) : res.body) as { sid?: string; message?: string };
  if (!parsed.sid) throw new Error(`${res.statusCode}: ${parsed.message ?? JSON.stringify(parsed)}`);
  return { sid: parsed.sid };
}
