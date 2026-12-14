## Why

The agent tells clients that the "אישור מס להצהרת הון" is a document they download from the fund's site. In real life it is usually a titled section inside the fund's **shortened** annual report ("דוח שנתי מקוצר"), and only sometimes a document of its own. So clients look for a file with that name, do not find it, and the agent has no good answer.

Real case (production, 6 Dec 2026, study fund at Globalnet):

- The agent wrote: "את "אישור מס להצהרת הון" ממנה צריך להפיק מהאזור האישי באתר גלובלנט ולשלוח לי כאן."
- The client answered: "אין באתר של גלובלנט - "אישור מס להצהרת הון", יש "דוח שנתי מפורט" ... זה עוזר?"
- The agent could not decide and sent the tax advisor a question that speaks of the certificate as a missing document.

The right reply was: the certificate is usually a section of the shortened annual report, please send that report.

Owner's facts (14 Dec 2026):

- The section "אישור מס להצהרת הון" is usually inside the shortened annual report.
- The detailed annual report ("דוח שנתי מפורט") usually does NOT hold it. People often think it does.
- Sometimes the certificate is a document of its own.

## What Changes

- The description of the three savings types (pension/provident, study fund, life-insurance savings) asks for the shortened annual report that holds the section "אישור מס להצהרת הון". It says the detailed report usually lacks the section, and that a stand-alone certificate is the less common form and is accepted too.
- The planner's rule for these three types changes the same way. The agent asks for the shortened annual report and names the section. It no longer tells the client to "produce the certificate" as if it were a file with that name.
- When a client says the site has no such certificate, or offers the detailed report, the agent answers by itself: it points the client to the shortened annual report. It does not send this to the team.
- After a rejected file the agent's reply depends on what was sent. After a detailed report it asks for the shortened one. After a shortened report it asks the client to check whether the site issues the certificate separately.
- **Not changed:** which files are approved. A file is approved only when the document prints the certificate heading, in any report or alone. The code check, the extraction field and the extraction prompts stay as they are.
- **Not changed:** website downloads. They already take annual reports only.
- **Not changed:** the annual-report agent. Its "אישור מס שנתי על הפקדות" is a different certificate.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `document-extraction`: the requirement "A savings document must carry the tax certificate" changes its wording part. Today it says the description asks for the certificate and the agent must not offer the short annual report. After the change the description and the agent ask for the shortened annual report that holds the certificate section, and the agent handles "no such document on the site" by itself. The approval rule inside the same requirement does not change.

## Impact

- `src/agents/declarationOfCapital/catalog.ts`: `descriptionHe` of `pension_provident`, `study_fund`, `life_insurance_savings`. This text reaches the planner (query section DOCUMENT TYPE REQUIREMENTS), the file classifier and the questionnaire mapping.
- `src/agents/declarationOfCapital/prompt/proven_facts.md`: the savings special case (system instructions, section `proven_facts`).
- Tests: `tests/capitalCatalog.test.ts`, and any test that holds the old description text.
- Evals: `evals/cases/planner.json` (new cases, and old cases whose expected wording conflicts). Planner, file classification and questionnaire mapping evals are re-run, because their input text changes.
- Docs: `docs/agents.md` (savings-family paragraph); the Notion pages of the three types if they repeat the old sentence.
- The static planner system prompt changes once, so the provider's prompt cache is rewritten once after deploy.
- No database migration. No API change. No change to stored documents: rows seeded from the old description already point to the type's requirements section.
