import { z } from 'zod';

/**
 * The body of the admin's test-client form (openspec `admin-test-client`):
 * the identity the monday kickoff would read from the CRM card and the
 * questionnaire item. Pure (no I/O imports) so the schema test stays light;
 * the enrollment lives in testClient.ts.
 */

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

export const TestClientSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    phone: z.string().trim().min(1).max(40),
    taxYear: z.number().int().min(2000).max(2100),
    idNumber: optionalText(40),
    fileNumber: optionalText(60),
    maritalStatus: z.enum(['married', 'not_married']).nullable().optional(),
    spouseName: optionalText(200),
    spouseIdNumber: optionalText(40),
    formAnswers: z
      .array(z.object({ question: z.string().trim().min(1).max(300), answer: z.string().max(4000) }).strict())
      .max(40)
      .optional(),
  })
  .strict();

export type TestClientInput = z.infer<typeof TestClientSchema>;

/**
 * The questionnaire answers a test client is stored with: the ones of the
 * request when a client of the agent type fills a form before the conversation
 * (shared/collectorProfile.ts · clientFillsForm), none for every other type,
 * also when the request carries some (openspec `capital-declaration-formless`).
 */
export function testClientFormAnswers<T>(fillsForm: boolean, sent: readonly T[] | null | undefined): T[] {
  return fillsForm ? [...(sent ?? [])] : [];
}

/**
 * Where a spouse the admin typed for a test client is stored as coming from.
 * The test client form stands for what the kickoff reads from monday: the
 * questionnaire for a type whose clients fill one, the CRM card for every other
 * type (openspec `capital-declaration-formless`, "No text the model of the type
 * receives names a questionnaire").
 */
export function testClientSpouseSource(fillsForm: boolean): 'questionnaire' | 'crm' {
  return fillsForm ? 'questionnaire' : 'crm';
}
