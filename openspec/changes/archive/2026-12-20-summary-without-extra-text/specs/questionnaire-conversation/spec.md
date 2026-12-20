## MODIFIED Requirements

### Requirement: The client approves a summary
When every due question has an answer, code SHALL send a summary: the family status and every question answered "yes", and nothing about questions answered "no". A question with offered answers SHALL be shown by its chosen options only: text that was added to such an answer (an employer, a fund, an amount) SHALL NOT appear in the summary. A question with no offered answers SHALL be shown by its text, under the topic of the question that opened it, and a long text SHALL be shortened in the summary. Leaving a text out of the summary, or shortening it, SHALL NOT change the stored answer, which keeps the whole text. The summary SHALL have two buttons, "הכל נכון" and "צריך לתקן".

After "צריך לתקן" code SHALL ask "מה לתקן?" and the client SHALL answer in free text. After a correction code SHALL send the questions that became due, if any, and then a new summary. A correction written directly in reply to the summary SHALL work the same way. An approval in words ("הכל טוב") SHALL count as "הכל נכון".

#### Scenario: Short summary
- **WHEN** a married client answered "yes" only to the client's work and to securities
- **THEN** the summary names the family status, the work and the securities, and no other topic

#### Scenario: Added detail stays out of the summary
- **WHEN** the client answered the work question with "כן, אני שכיר באינטל ובטבע" and the stored answer holds "כן" with the added text "אינטל, טבע"
- **THEN** the summary line of the work topic says "כן" and names no employer, and the stored answer still holds "אינטל, טבע"

#### Scenario: Several chosen options with an added detail
- **WHEN** the client chose the donations and the finished degree in the tax credits question, and the stored answer holds an added text about them
- **THEN** the summary line of the tax credits names the two chosen credits and nothing more

#### Scenario: A free-text answer is shown
- **WHEN** the client answered "כן" to other income and then wrote "זכיתי בפיס"
- **THEN** the summary shows "זכיתי בפיס" under the other income topic

#### Scenario: Correction that opens a question
- **WHEN** the client replies to the summary with "טעיתי, כן השכרנו דירה אחת"
- **THEN** the rental answer and the number of apartments are stored, the question whether the client lives in rent is asked, and a new summary follows

#### Scenario: Correction to family status
- **WHEN** the client corrects "נשוי/אה" to "גרוש/ה"
- **THEN** the spouse questions and their answers no longer appear in the new summary
