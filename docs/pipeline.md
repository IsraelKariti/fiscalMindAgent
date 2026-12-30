# The conversation pipeline, step by step

Every step and every decision of the declaration-of-capital conversation is one
named function. This file is the map: the step in plain words, then the file
and the function. The order inside each part is the order the code runs.
Trace names (`validate_message`, `verify_extraction`, ...) are the names the
audit rows and the admin's trace view use.

Paths are relative to `src/`. `DOC` = `agents/declarationOfCapital/`,
`SH` = `agents/shared/`.

Every rule that checks an answer of a model is one function in its own file:
`DOC/checks/<stageKey>/`, `agents/annualReport/checks/planner/` and
`SH/checks/<stageKey>/`, file name = the id of the check in camelCase. The
functions this map names for a code check (`validateFileSplit`,
`validateClassification`, `gateDecision`, `checkExtractedData`, ...) run those
files in order. The list of all of them is `CODE_CHECKS` in
`SH/codeChecks.ts`. Keep it that way when adding a rule: one new file, one new
entry in `SH/codeCheckEntries/`.

## A. An inbound WhatsApp message

| Step | File · function |
| --- | --- |
| Twilio webhook arrives; the turn is counted as in flight | `webhook/twilioRoute.ts` · route handler → `webhook/onInboundWhatsApp.ts` · `onInboundWhatsApp` (`orchestration/inboundTurn.ts` · `withInboundInFlight`) |
| Kill switch, sender number → agent instance → client | `webhook/onInboundWhatsApp.ts` · `onInboundWhatsApp` |
| Telemetry regex over the body (log only, no block) | `webhook/onInboundWhatsApp.ts` · `logInjectionTripwires` |
| Store the message once per Twilio MessageSid | `webhook/onInboundWhatsApp.ts` · `storeInboundMessage` |
| Opt-out keyword disables WhatsApp | `webhook/onInboundWhatsApp.ts` · `isOptOut`, `disableWhatsAppOnOptOut` |
| Cancel the outdated pending send, stamp "processing" (the inputs are being analyzed; openspec `turn-activity-states`) | `webhook/onInboundWhatsApp.ts` · `cancelPendingSendAndShowProcessing` |
| Stamp the cancelled draft with the time and the reason (`client_message` here; every `removeFutureMessage` caller names its own, openspec `discarded-message-analytics`) | `orchestration/removeFutureMessage.ts` · `removeFutureMessage` → `db/queries/messages.ts` · `markDiscarded`, `supersedePendingReview` |
| Store the media items (see B) | `webhook/onInboundWhatsApp.ts` · `ingestMessageMedia` |
| OTP reply for a website login? Handled by the fetch worker, no replan | `DOC/documentFetch/inboundOtp.ts` · `maybeHandleOtpInbound` (called from `DOC/index.ts` · `onInboundMessage`) |
| A type with a fixed questionnaire: a button, a list row, a form, an offered answer typed in full, or option numbers are handled by code, with no model call and no screening (see J); anything else goes on | `annualReport/questionnaireInbound.ts` · `handleQuestionnaireInbound` (called from `DOC/collectorAgent.ts` · `onInboundMessage`) |
| Which messages are screened | `DOC/screenInbound.ts` · `inboundMessageToScreen` |
| `injection_detection_regex` → `injection_detection_llm` → `validate_injection_scan`, fail closed | `SH/injectionScreen.ts` · `runInjectionScreen` (`runInjectionRegexStep`, `screenForInjection`, `recordScanGate`; gate rules `SH/injectionScanRules.ts` · `validateInjectionScan`) |
| Attack found: withhold the message, audit `injection.cycle_suppressed` | `DOC/screenInbound.ts` · `withholdMessage` |
| Attack found: fixed reply, no model | `DOC/screenInbound.ts` · `sendBlockedReply` |
| Screen could not run (provider held, openspec `llm-provider-outage`): the message waits for its screen, no reply, client marked held | `DOC/screenInbound.ts` · `screenMessageRow`, `holdMessage` → `orchestration/outageHold.ts` · `holdClientForOutage` |
| Ask for one planner run per turn (debounced) | `orchestration/requestReplan.ts` · `requestReplan` → `orchestration/inboundTurnCore.ts` · `createReplanRequester` |
| Plan now, wait, or force? (a hold → wait, never force) | `orchestration/inboundTurnRules.ts` · `decideReplan`, `isTurnSettled`; `orchestration/outageRecovery.ts` · `plannerHeld` |
| The replan job: wait/force, kill switch, plan, re-run if the client wrote meanwhile | `queue/replanWorker.ts` · `onReplan` → `orchestration/setFutureMessage.ts` · `setFutureMessage` → D |
| Name what started the cycle (`client_message` here; every `setFutureMessage` caller passes a `PlanTrigger`) and mint the cycle id every planner call and the draft record (`llm_calls.plan_run_id`, `emails.plan_run_id`) | `orchestration/setFutureMessage.ts` · `setFutureMessage` (hints `trigger`, `planRunId`) → `DOC/plan.ts` · `askPlanner` (log), `scheduleFollowUp` → `orchestration/scheduleDraftMessage.ts` · `scheduleDraftMessage` |

## B. An inbound file

| Step | File · function |
| --- | --- |
| Download from WhatsApp, name the file | `webhook/ingestWaMedia.ts` · `ingestWaMedia`, `downloadTwilioMedia`, `waMediaFilename` |
| Store with retry; a lost file is audited (`file.ingest_failed`) | `webhook/ingestInboundFileCore.ts` · `ingestInboundFileWith` |
| Start the analysis | `webhook/analyzeStoredFile.ts` · `analyzeStoredFile` → `DOC/analyzeInboundFile.ts` · `analyzeInboundFile` |
| Unsupported type or size → marked unsupported | `DOC/analyzeInboundFile.ts` · `skipUnsupportedFile` (`DOC/analyzeFile.ts` · `isAnalyzable`) |
| What the model reads: a PDF/image as is, a spreadsheet rendered to text by code; an unreadable spreadsheet → marked failed | `DOC/analyzeInboundFile.ts` · `renderForModel` → `SH/modelFile.ts` · `toModelFile` (`SH/spreadsheetText.ts` · `renderSpreadsheetText`) |
| Keep the "processing" stamp fresh before each slow step | `DOC/analyzeInboundFile.ts` · `keepProcessing` |
| The three injection layers over the file (filename + text layer, then the bytes) | `DOC/analyzeInboundFile.ts` · `screenFileForAttackText` → `SH/injectionScreen.ts` · `runInjectionScreen` (`screenFileForInjection`) |
| Attack found: quarantine the file | `DOC/analyzeInboundFile.ts` · `quarantineFile` |
| Provider held at any model step (screen, split, classify): the file stays pending, marked held, client marked held | `DOC/analyzeInboundFile.ts` · `holdFile` → `orchestration/outageHold.ts` · `holdClientForOutage` |
| Split a multi-document PDF, or keep the whole file on any trouble | `DOC/analyzeInboundFile.ts` · `splitOrKeepWhole` → `splitIntoChildren` |
| `file_splitting` LLM call | `DOC/splitFile.ts` · `splitFile`, `buildFileSplitCall` |
| `validate_file_split` gate + step row | `DOC/splitFileRules.ts` · `validateFileSplit`; `DOC/analyzeInboundFile.ts` · `recordFileSplitGate` |
| Cut the PDF and store the children (clean up on failure) | `DOC/analyzeInboundFile.ts` · `cutIntoChildren`, `storeChild` |
| Classify each child / the whole file | `DOC/analyzeInboundFile.ts` · `classifyChildren`, `classifyAndStore` |
| Which checklist items may match (only agreed items) | `DOC/analyzeFileRules.ts` · `classifierCandidates` |
| `file_classification` LLM call | `DOC/analyzeFile.ts` · `analyzeFile`, `buildAnalysisCall` |
| `validate_classification` gate + step row | `DOC/analyzeFileRules.ts` · `validateClassification` (`classificationQuarantined`); `DOC/analyzeInboundFile.ts` · `recordClassificationGate` |
| Store the verdict; name a split child | `DOC/analyzeInboundFile.ts` · `classifyAndStore`, `labelChild` (`DOC/splitChildNames.ts` · `childLabel`) |

## C. The questionnaire (form intake) and the kickoff

| Step | File · function |
| --- | --- |
| Kickoff webhook from monday | `webhook/mondayKickoffRoute.ts` · route handler → `startClientForItem` |
| The board must be a configured client source | `webhook/mondayKickoffRoute.ts` · `kickoffBoard` |
| Which client the row is about (CRM link flow, or email/phone cell; enroll on the spot) | `webhook/mondayKickoffRoute.ts` · `resolveKickoffClient` → `DOC/kickoff.ts` · `resolveDeclarationClient` |
| The tax advisor named on the row (first person of the people column → monday user → accountant / staff row / unmatched; empty cell clears) | `DOC/kickoff.ts` · `resolveTaxAdvisor` → `DOC/taxAdvisor.ts` · `matchTaxAdvisor` |
| Remember the board row on the client | `webhook/mondayKickoffRoute.ts` · `rememberBoardRow` |
| Admin re-reads the advisor of every remembered row (view-as only, `POST /clients/tax-advisor-backfill`; refuses without a monday connection; counts updated / cleared / unchanged / skipped / failed) | `DOC/taxAdvisorBackfill.ts` · `backfillTaxAdvisors` |
| The client's remembered monday row (none → skipped) | `DOC/taxAdvisorBackfillRules.ts` · `rememberedRow` |
| The configured board that maps the advisor column (not a source / unmapped → skipped) | `DOC/taxAdvisorBackfillRules.ts` · `boardForRow` |
| Fetch the row and resolve the advisor (row gone / API error → failed) | `DOC/taxAdvisorBackfill.ts` · `rereadAdvisor` → `DOC/kickoff.ts` · `resolveTaxAdvisor` (users lookup memoised per run: `DOC/taxAdvisorBackfillRules.ts` · `memoisedUsersLookup`) |
| Same person and match → unchanged, nothing written | `DOC/taxAdvisorBackfillRules.ts` · `advisorChanged` |
| Store (null clears), audit `client.tax_advisor_backfilled` with the admin as actor | `DOC/taxAdvisorBackfill.ts` · `storeBackfilledAdvisor` |
| Only a never-contacted client with no held/scheduled draft starts (paused or not) | `webhook/mondayKickoffRoute.ts` · `isStartable` → `orchestration/holdRule.ts` · `kickoffStartable` |
| The row must name a tax advisor with an email (column unmapped / cell empty / email unreadable → `agent_fields.kickoff_blocked` + audit `client.kickoff_refused`, nothing drafted, header badge; a passing kickoff clears the stamp) | `webhook/mondayKickoffRoute.ts` · `hasTaxAdvisor` → `DOC/kickoffGate.ts` · `kickoffBlockReason`, `refuseKickoffWith` |
| Audit `client.kickoff_triggered`; the client stays paused only while the instance's first-message approval is on | `webhook/mondayKickoffRoute.ts` · `recordKickoff` |
| Map the form onto the checklist before the first draft (failure → full interview) | `webhook/mondayKickoffRoute.ts` · `preResolveFromForm` → `DOC/formIntake.ts` · `applyFormIntake` |
| Sanitize the answers; an all-empty form is not submitted | `DOC/formIntake.ts` · `sanitizeFormAnswers` |
| The three injection layers over the answers (a failure throws → no intake) | `DOC/formIntake.ts` · `screenFormAnswersForAttackText` → `SH/injectionScreen.ts` · `runInjectionScreen` |
| Attack found: audit and skip the intake | `DOC/formIntake.ts` · `recordFormIntakeSuppressed` |
| Which rows the form may settle | `DOC/formIntake.ts` · `loadResolvableRows` |
| `questionnaire_schema_mapping` LLM call | `DOC/formIntake.ts` · `mapFormToChecklist` (`DOC/formIntakeCall.ts` · `buildFormIntakeCall`) |
| `validate_form_resolutions` gate + step row | `DOC/formIntakeRules.ts` · `validateFormResolutions`; `DOC/formIntake.ts` · `gateFormResolutions` |
| Write the accepted resolutions | `DOC/formIntake.ts` · `applyFormResolutions` |
| Enrollment pauses the client only when manual kickoff + first-message approval on (`agent_instances.first_message_approval`) | `orchestration/holdRule.ts` · `enrollsPaused` (used by `DOC/kickoff.ts` · `enrollDeclarationClient`, `shared/clientImportScan.ts`) |
| First draft, held: paused + never contacted + manual kickoff → planner runs in hold mode (approval off → client running → normal draft + queued send) | `api/draftFirstMessage.ts` · `draftFirstMessage` → `orchestration/setFutureMessage.ts` · `setFutureMessage` (`orchestration/heldFirstMessage.ts` · `isHeldFirstMessageClient`, `holdsFirstMessage`) → D |
| Store the held draft with its planned time, queue nothing | `orchestration/scheduleDraftMessage.ts` · `scheduleDraftMessage` (`hold`) |
| The same intake on the first resume from the workspace | `api/workspace.ts` · pause route handler |
| Resume: restore the preserved draft at its time / send it now when its time passed / keep a draft held for admin review / redraft | `orchestration/resumeFutureMessage.ts` · `resumeFutureMessage` → `orchestration/resumeDecision.ts` · `resumeAction`; send now = `orchestration/sendFutureMessageNow.ts` · `enqueuePreservedSendNow` |
| Send now: refuse a draft that awaits admin review (409, nothing moves) / promote the queued job | `orchestration/sendFutureMessageNow.ts` · `sendFutureMessageNow` (`orchestration/reviewWait.ts` · `awaitsAdminReview`) |
| Send now, after waiting for the client lock: is the scheduled message still the one the click meant? If it left meanwhile, nothing is promoted (the next message, such as the weekly reminder, keeps its time) | `orchestration/sendNowTarget.ts` · `sendNowTarget` |
| The scheduled message's review state for every viewer (`nextScheduled.reviewPending`, `heldAt`) | `api/workspace.ts` · client read handler → `orchestration/reviewWait.ts` · `reviewWaitState` |
| What a paused client's timeline shows: one paused line, nothing of the preserved message | `web/src/components/pausedView.ts` · `pausedLine` |
| Resume of a preserved message: the modal shows its text and timing first (planned time / sent immediately / waits for the admin), checked against the clock at open, while open and at the confirm press | `web/src/components/Timeline.tsx` · `requestResume` → `web/src/components/ResumePreviewModal.tsx` · `ResumePreviewModal` → `web/src/components/pausedView.ts` · `resumeTiming` |
| Retry of a failed held first draft | `api/workspace.ts` · redraft route handler |

## D. The planner (one cycle)

| Step | File · function |
| --- | --- |
| The cycle | `DOC/plan.ts` · `planFollowUp` |
| Load the snapshot: thread, checklist, files, channel, fetch contexts, intake state | `DOC/plan.ts` · `loadPlanningContext` (`loadWaChannelOrThrow`, `lastInboundWhatsAppAt`, `DOC/intakeState.ts` · `buildIntakeState`, `allDocumentsSettled`) |
| No usable WhatsApp channel → the cycle fails loudly | `DOC/plan.ts` · `loadWaChannelOrThrow` (`getWaChannelState`) |
| Which templates this client may get: intro only before the first delivered message, reopen only after; the rest listed as hidden | `DOC/templatePurpose.ts` · `splitTemplatesByPurpose` (`hiddenTemplateReason`; `emails.hasDeliveredOutbound`) |
| Build the prompt (lost files, fetch section, the verification results the client has not heard yet); the system prompt is static; the input is ordered by how often each part changes (openspec `planner-prompt-caching`) | `DOC/plan.ts` · `buildPlannerPrompt` (`documentFetchPromptInputs`, `verificationResultsForPrompt`, `documentFetch/flow.ts` · `sitesForUnnamedRows`) → `DOC/prompt.ts` · `buildPrompt` |
| The system prompt as named blocks, in order: template, scheduling contract, input-safety rule, calendar; `buildSystemPrompt` joins them (openspec `admin-agent-type-page`) | `DOC/prompt.ts` · `systemPromptBlocks` |
| The order of the input sections inside each group (fixed, stable, volatile): read from one list, which the admin's agent type screen also shows | `DOC/prompt.ts` · `PLANNER_INPUT_LAYOUT` (`sectionsInLayoutOrder`, `plannerInputSectionsFor`) |
| The client's fence token: fixed per client, derived with a server secret, never stored | `shared/promptSafety.ts` · `plannerFenceToken` |
| Cut the thread at the agent's last delivered message: earlier conversation / new client messages | `DOC/prompt.ts` · `splitThreadAtLastOutbound` |
| The submitted questionnaire, when one is stored: the first part of the input, before the earlier conversation (fixed after kickoff, so inside the cached start; openspec `cache-submitted-questionnaire`) | `DOC/prompt.ts` · `buildFormAnswersSection` (placed by `buildPrompt`) |
| The requirements paragraph of every document type of the catalog, once per type: the DOCUMENT TYPE REQUIREMENTS section, after the questionnaire and before the earlier conversation; it depends on the tax year only, so it never changes between two calls and sits inside the cached start (openspec `planner-static-type-requirements`) | `DOC/prompt.ts` · `buildTypeRequirementsSection` (placed by `buildPrompt`) |
| Whether a REQUIRED DOCUMENTS line points to its type's entry in that section (a live row whose stored description differs from the catalog text) | `DOC/prompt.ts` · `typeKeyNeedingRequirements` (`typeRequirementsReference`) |
| The earlier conversation, one text part per message: its text, then its files (byte-identical on every later run while no file line changes) | `DOC/prompt.ts` · `buildOldConversationParts` (`renderThreadMessage`) |
| The attachment lines of each message, by message id: the stored files with their content analysis; the files that could not be stored (openspec `planner-files-under-messages`) | `DOC/prompt.ts` · `filesByMessage` (`formatFileAnalysis`) |
| The new client messages, numbered on from the earlier ones, then the decision line — the last thing in the input | `DOC/prompt.ts` · `buildNewMessagesSection` |
| Join the parts into one input string and the block cuts a caching provider uses | `DOC/prompt.ts` · `joinInputParts` |
| Which prompt-cache marks an Anthropic request carries: the instructions, the end of the earlier conversation, the end of the stable sections (all three the admin lifetime), the end of the newest message of a tool loop (always 5 minutes) | `llm/wireRequest.ts` · `cacheMarksOf` (`splitInputBlocks`) → `llm/anthropic.ts` · `withCacheMarks` |
| An outgoing text (message, template variable, team question) that repeats the fence token is refused | `shared/promptSafety.ts` · `fenceTokenFault` (called from `DOC/decisionSchema.ts` · `normalizeFollowUpMessage`, `validateTeamQuestion`)
| Which pending rows name no company, and the fetch sites a company answer would unlock for each (the row's "חברה: לא ידועה" line, openspec `item-company-clarification`) | `DOC/companyClarification.ts` · `rowCompanyUnknown`, `sitesForUnnamedRow` → `DOC/prompt.ts` · `companyUnknownLine` → `DOC/prompt.ts` · `buildPrompt` (`buildSystemPrompt` — its last part is the `send_at` calendar, `buildUpcomingDatesBlock` —, `buildRunContextSection`) |
| The facts an approved property paper proved (the "הוכח במסמך שאושר" line of the list and of FILE CONTENT VERIFICATION RESULTS) | `DOC/provenFacts.ts` · `provenFactsOf`, `provenFactsLine` |
| What the gate may accept this cycle | `DOC/plan.ts` · `buildDecisionContext` |
| Which agent type the client belongs to, and so which catalog, prompt, tool list, questions and wording the cycle uses (openspec `annual-report-agent`) | `shared/clientWork.ts` · `profileOfClient` (`shared/collectorProfile.ts` · `profileFor`, `profileOrCapital`); the wording "for the capital declaration" / "for the annual report of <year>" · `forWorkHeOfClient` |
| The questions of the agent type with the answers stored so far, and where the questionnaire stands (annual report only; the capital declaration has none) | `DOC/plan.ts` · `loadAnswers`, `questionnaireStateOf`, `questionnaireForPrompt` (`annualReport/questionnaire.ts`) |
| Which questions are due and still open | `DOC/plan.ts` · `unansweredQuestions` (`annualReport/questionnaire.ts` · `openQuestions`) |
| INTAKE QUESTIONS AND ANSWERS prompt section: a status line of the questionnaire, then every question with its key, kind, options, the types it decides and its state (NOT DUE / NOT ANSWERED / ASKED LAST / ANSWERED); placed directly after CLIENT IDENTITY, before REQUIRED DOCUMENTS (INTAKE STATUS follows the document list); absent for a type without questions | `DOC/prompt.ts` · `buildIntakeQuestionsSection` |
| `record_answer` rules (openspec `intake-questions`): a due question of the client's agent type or the key `summary`, option ids the question defines, a free answer only where one is needed, a quote found verbatim in an inbound message the model was shown (never a withheld one), once per question per run | `annualReport/tools/recordAnswer.ts` (check), `DOC/decisionJudge.ts` · `judgeRecordAnswer` |
| `record_answer` step: the answers of a step run before its other calls; each one is stored (one row per client and question, a later answer replaces the earlier one), audited as `client.answer_recorded` with the previous answer, and recorded as its own step; `all_correct` under the key `summary` approves the questionnaire (see J) | `DOC/plan.ts` · `runRecordAnswers` → `applyRecordedAnswer` (`queries/clientAnswers.ts` · `upsert`), `approveInWords` |
| `goal_complete` while the client has not approved the summary, or a question is open again: refused, naming the open questions | `DOC/decisionJudge.ts` · `judgeGoalComplete` (`LiveGoalState.summaryApproved`, `unansweredQuestions`), `judgeRun` |
| While the questionnaire is open, the calls that change the document list, attach a file or start a download are refused | `DOC/standaloneStep.ts` · `runStandaloneStep` |
| The closed window with no template of the purpose the client needs (`intro` before the first contact, `reopen` after): the cycle fails with a message that names the missing purpose | `DOC/templatePurpose.ts` · `missingTemplateReason` |
| `planner` LLM call — the tool loop (openspec `planner-answer-tools`): the same tools of the agent type on every request (15 for the capital declaration, 18 for the annual report; both agent types offer them under long names — `declarationOfCapital/toolNames.ts`, `annualReport/tools/names.ts` — and the engine runs a call by its shared name) (the list never depends on the client, so the provider cache prefix stays valid); every turn's calls are judged and executed by `executeTurn` and answered with their results; the run ends on an accepted terminal call (`send_whatsapp_text` / `send_whatsapp_template` / `goal_complete` / `client_declined` / `wait`, and for the annual report `ask_next_questionnaire_question`), after two turns without a call (one corrective note in between, `endingCorrectionNote`), or at the step limit of the type (`maxSteps`: 12, annual report 60); one llm_calls row for the run; bill usage | `DOC/plan.ts` · `askPlanner` → `DOC/decide.ts` · `decide`, `buildDecisionCall` (`DOC/decisionTools.ts` · `DECISION_TOOLS`, `toolJsonSchemas`) → `llm/llmCall.ts` · `runLlmCall` → `runToolCallLoop` → `llm/toolLoop.ts` · `runToolLoop` (transcript replay per provider: `llm/toolTransport.ts`) |
| One turn: the `tool_calls` check per call (`parseTurnCalls`: the tool exists, the tool applies to this client now — `toolUnavailableReason` — and the arguments match its schema), the calls in the fixed safe order (`inExecutionOrder`), the checklist units judged and applied, the ties verified, the team question, the fetch step, the terminal call; each call answered with its result; two check rows per turn: `validate_tool_calls`, stored as soon as the `tool_calls` check has finished and before the step of any call (`recordToolCallsRow`, which waits for the insert), and `validate_message` at the end of the turn, the full list (`tool_calls`, one `business_rules` per call, `message_judge`, `ending` on the last turn). The trace shows the `validate_message` row only when it lists a check that no other row of the turn shows (`web/src/components/timelineRows.ts` · `showsTurnSummary`) | `DOC/plan.ts` · `executeTurn` → `runChecklistUnits` (`DOC/decisionJudge.ts` · `judgeChecklistUnits` → `DOC/decisionTools.ts` · `checklistUnits`, `assembleCalls` → `DOC/decisionSchema.ts` · `normalizeChanges`: `validateResolutions`, `validateAddedInstances`, `validateRetirements`, `validateStatedCosts`, `validateStatedVehicles`, `validateMatchedFiles`; a `set_company` call by `judgeSetCompany`, from its own parameters), `runTies` (`judgeTies`), `runAskTeam` (`judgeAskTeam`), `runDocumentFetch` (`judgeDocumentFetch`), `runTerminals` (`judgeMessage`, `judgeGoalComplete`, `judgeDecline`); gate rows `recordToolCallsRow`, `recordGateRow`; a refused call `refuseCall` → `DOC/toolStepDetails.ts` · `refusedDetail` |
| One step of the annual report planner, whose tools each work alone (openspec `annual-report-planner-tools`; `stepRunner` = `standalone`): the calls sorted into answers, list, files, office question, reminders, download; an ending call that is not the only call of its step refused; every call judged by its own tool on the state of that moment; the files of the step as one group; the next step added to a result in four cases; the run ends on an accepted ending call or at 60 steps | `DOC/plan.ts` · `executeTurn` → `executeStandaloneTurn` → `DOC/standaloneStep.ts` · `runStandaloneStep` (`planStep`; the tool's `check` in `annualReport/tools/`; `DOC/nextStep.ts` · `nextStepHints`), the work by `DOC/plan.ts` · `standaloneHost` |
| The result text a call is answered with: the step's outcome line, the id of a created row, the tie's verdict | `DOC/toolStepDetails.ts` · `toolResultText`, `tieResultText`; (the step also holds `args`, the call as the model sent it, and on a refusal `refusedBy`, the code check that wrote it — `shared/checkFailure.ts`); written on the step as `result` (`DOC/plan.ts` · `recordToolStep`) |
| Which received files prove their own item (a report of a known institution, high confidence, every holder the client or the spouse by first and last name) — the pool `proven_by_file_id` may cite for a needed resolution or an addition of the file's type; their file lines carry the "self-evident" marker | `DOC/selfEvidentFiles.ts` · `selfEvidentFilesOf` (`selfEvidentFileOf`, `selfEvidentMarker`; names via `sharedNameTokens` in `DOC/spouseIdentity.ts`), built in `DOC/plan.ts` · `buildIntakeState` |
| A file cited instead of a client quote (`proven_by_file_id`): a self-evident file settles or adds exactly one item of its type (the item then named with the company and employer — `selfEvidentItemName` — and carrying the file), or an approved property paper for the appendix change its seller kind implies | `DOC/decisionSchema.ts` · `validateProvenByFile` → `instancesOnSelfEvidentFile` (pools: `selfEvidentFilesOf`; `DOC/provenFacts.ts` · `approvedPropertyFilesOf`) |
| A cost the client stated in the chat (`stated_costs` / an instance's `stated_cost`): the item is a pending cost declaration, the quote is verbatim, the amount is written in the quote (checks `stated_cost_item_allows`, `stated_cost_amount_in_quote`) | `DOC/decisionSchema.ts` · `validateStatedCosts` (`statedCostTargetFault`, `amountAppearsIn`) |
| The apply phase: every accepted tool call is executed and recorded as its own step named after the tool, with its parameters (ids + names) and outcome — `reason` is the outcome line the trace row shows (openspec `conversation-trace`) | `DOC/plan.ts` · `recordToolStep`; detail builders `DOC/toolStepDetails.ts` |
| `set_required` — one step per call: resolved not_required / required (the rows created), or no change | `DOC/plan.ts` · `applyResolutions` (`DOC/toolStepDetails.ts` · `resolveDocumentDetail`) |
| `add_instance` — the row it created, its status, the files it named that code accepted / refused (written after the files are assigned; in a turn with no file to attach `runTies` writes it at once). The result always names the id of the row, also when code gave the item another name than the call did (a file that proves its item). A call the checks refused keeps its refusal step | `DOC/plan.ts` · `applyAdditions` (rows) → `recordAddInstanceSteps` (`addInstanceDetail`) |
| `set_company` — one step per call: a pending institution-bound row that named no company takes the company the client named ("<name> — <company>", the table's label or the client's text); gate checks `set_company_row_allows`, `set_company_in_quote`, `set_company_recognised`; audit `document.company_set`; the list is reloaded so an `add_instance` sibling of the same answer sits next to the renamed head (openspec `item-company-clarification`) | `DOC/decisionJudge.ts` · `judgeSetCompany` → `DOC/decisionSchema.ts` · `validateSetCompany` (`DOC/companyClarification.ts` · `companyRename`, `companyAppearsInQuote`) → `DOC/plan.ts` · `applyCompanies` (`clientDocuments.setCompanyName`; `setCompanyDetail`) |
| `retire_document` — one step per call; what replaced the row (other documents / the client's declaration — a statable paper of the row's type added or stated in the same answer) is derived in code, stored as `replaced_by` and shown in the step and the audit event (openspec `retired-by-declaration-tab`) | `DOC/plan.ts` · `applyRetirements` (`DOC/retirementReplacement.ts` · `replacementOfRetirement`; `retireDocumentDetail`) |
| `state_cost` — a cost declaration closed by the client's chat message: the row becomes `stated` with the statement as its evidence | `DOC/plan.ts` · `applyStatedCosts` (`clientDocuments.markStated`; `stateCostDetail`) |
| `state_vehicle` — the client's statement about a vehicle (make, model, year, plate, cost — any subset) merged into the vehicle declaration row, which becomes `stated`; a later statement adds facts | `DOC/plan.ts` · `applyVehicleDeclarations` (`clientDocuments.markStatedVehicle`, `vehicleDeclaration.ts` · `mergeVehicleEvidence`; `stateVehicleDetail`) |
| A changed checklist: reload the rows and build the list state again (`DOC/intakeState.ts` · `buildIntakeState`), so the checks of the next turn read the list as it is now — a row decided in turn 1 is a decided row in turn 2; tell the accountant about rows born claimed | `DOC/plan.ts` · `settleChecklistChanges` |
| Which proposed file ties are allowed (split parents, company agreement) | `SH/fileEvidence.ts` · `applicableFilePairs`; `DOC/fileTies.ts` · `filterPairsByCompany` (`companyRefusal`, `paperRefusal`) |
| Do the type of a file and the type of an item that names no company agree? Equal types, or a bank account report with a mortgage item | `DOC/fileTies.ts` · `tieTypesAgree` |
| Split an item per company / employer; a company the item's name already names is never appended again, also when the name names a second company | `DOC/plan.ts` · `splitItemsByCompany` → `DOC/companySplit.ts` · `planCompanySplit` (pure) → `DOC/institutions.ts` · `institutionsNamedIn` |
| Files the model named for rows it just created | `DOC/fileTies.ts` · `assignFilesToNewRows` |
| Collect, claim, or leave pending? A `tie_file` alone collects the row (no `mark_collected` needed); a tie never claims; the file the check already rejected is not collected again | `DOC/fileTies.ts` · `decideCollectOrClaim` |
| Mark collected / claimed | `DOC/plan.ts` · `markCollected`, `markClaimed` |
| Link each file under its document | `DOC/plan.ts` · `linkFilesToDocuments` |
| `tie_file` / `mark_collected` steps — the group outcome of `collectFiles` attributed to each call: tied, re-pointed to the row the split created (rename + siblings), refused (reason), ignored (unknown / quarantined / split parent); collected, claimed, pending (reason), unchanged, skipped after verification | `DOC/plan.ts` · `recordCollectionSteps` → `DOC/toolStepDetails.ts` · `attributeCollectionOutcome` (pure) |
| Which file each collected document is checked against | `DOC/plan.ts` · `pickVerificationTargets` |
| The ties of a turn are verified at once (one batch, processing stamp on, drafting stamp back), the snapshot reloaded for the next turn, and each tie step and result carry the verdict (openspec `planner-answer-tools`, "A file tie is verified before the model continues") | `DOC/plan.ts` · `runTies` → `collectFiles` (steps buffered: `deferSteps` / `pendingSteps`) → `pickVerificationTargets` → `DOC/verifyDocument.ts` · `verifyBatch` → E → `reloadSnapshot`; verdict text `DOC/toolStepDetails.ts` · `tieResultText` |
| `goal_complete` terminal call: accepted only when every row is settled on the live documents, with no confirmation from the client (refused with the names of the open rows otherwise); then `goal.completed`, the closing message, the accountant email | `DOC/plan.ts` · `completeGoal` (`DOC/decisionJudge.ts` · `judgeGoalComplete`; the settled rule `DOC/goalCompletion.ts` · `isListSettled`) |
| The accountant's manual change of the list: the goal completes when the list is settled (no confirmation from the client), and reopens when a row of a complete client reopens | `DOC/router.ts` · `onDocumentsChanged` (`DOC/goalCompletion.ts` · `goalTransitionAfterChange`) |
| `conclude` step, written by code at the end of every run: how it ended (message scheduled / goal completed / client declined / failed), the terminal call's reasoning, the turn count; a run without an ending fails loudly and its last gate row has `ending` failed | `DOC/plan.ts` · `planFollowUp` → `recordConclude` (`DOC/toolStepDetails.ts` · `concludeDetail`) |
| `send_closing`: the fixed closing message after completion (open 24h window only, never a template; both completion paths) | `DOC/plan.ts` · `sendClosingMessage` (`DOC/closingMessage.ts` · `closingMessageDelivery`) |
| Closing message text (thanks by first name, the accountant will be in touch if needed) | `DOC/closingMessage.ts` · `closingMessageText` |
| Is this inbound the intro template's decline button (payload `decline`, or exactly its text)? — handled in code, no planner call | `DOC/index.ts` · `onInboundMessage` → `DOC/clientDeclineRules.ts` · `isDeclineButton` (`DOC/clientDecline.ts` · `inboundMessageBody`) |
| `client_declined` terminal call: the client refused in words — the whole run; refused after a tie, a checklist change, a team question or a fetch step | `DOC/decisionJudge.ts` · `judgeDecline`; `DOC/plan.ts` · `declineRun` |
| `wait` terminal call (openspec `wait-for-team-answer`): the agent ends the run with no message and nothing scheduled, by its own decision and with its reason; refused with an empty reason, in a run that asked the team, tied a file, changed the checklist or set a fetch step, and when the accountant started the run with the manual redraft | `DOC/decisionJudge.ts` · `judgeWait` |
| `wait` step: stamp the client as waiting with the reason (cleared when the next planner attempt starts — `queries/clients.ts` · `markDraftingStarted`), record the step, publish the update; nothing is scheduled and nothing starts a run by time | `DOC/plan.ts` · `waitRun` (`queries/clients.ts` · `markWaiting`; `DOC/toolStepDetails.ts` · `waitDetail`) |
| Is the agent waiting by choice? — the timeline shows the calm waiting notice with the reason and "write now" (the manual redraft), never "stuck" | `web/src/components/turnActivity.ts` · `resolveTurnActivity` (`chosen_wait`) |
| `client.declined` → drop the pending send → `send_decline_ack` (fixed text, open window only) → `email.accountant_sent` (kind `declined`, missing documents) | `DOC/clientDeclineRules.ts` · `handleClientDeclineWith` (`DOC/clientDecline.ts` · `handleClientDecline`; `declineAckDelivery`, `declineAckText`, `missingDocumentNames`; `queries/clients.ts` · `markDeclined`; `DOC/notifyAccountant.ts` · `sendDeclinedEmail`) |
| Collection window ended: the 00:10 scan pauses the client, marks it handed off and emails the accountant | `queue/overdueScanWorker.ts` → `DOC/overdueScan.ts` · `runOverdueScan` (`queries/clients.ts` · `listOverdueForAgentTypes`, `markOverdueStopped`) |
| Is today a business day (not Friday, Saturday, a chag or an erev chag)? — the 09:00 job sends nothing otherwise | `queue/overdueScanWorker.ts` · `ensureHandoffNoticeScheduler`, `overdueQueueJobKind` → `DOC/handoffNoticeSend.ts` · `runHandoffNoticeScan` (`DOC/handoffNotice.ts` · `runHandoffNoticeScanWith`; `shared/sendAtGuard.ts` · `isBlockedLocalDate`) |
| Which stopped clients have not been told yet (still paused, stopped at most 7 days ago, no notice) | `queries/clients.ts` · `listHandoffNoticeDue` (`DOC/handoffNotice.ts` · `handoffNoticeSince`) |
| Handoff notice to the client (openspec `handoff-notice`): skipped on admin pause or when nothing can carry it; claimed once; the fixed `handoff` template is sent and recorded on the timeline; a refused send gives the claim back | `DOC/handoffNoticeSend.ts` · `sendHandoffNotice` (`handoffTemplate`; `DOC/handoffNotice.ts` · `sendHandoffNoticeWith`; `queries/clients.ts` · `claimHandoffNotice`, `releaseHandoffNotice`; `twilio/sendAndRecord.ts` · `sendWhatsAppTemplateAndRecord`) |
| Who the notice names (stored tax advisor with an email, else the accountant), its three variables, can it go out | `DOC/handoffNotice.ts` · `handoffNoticeAdvisor`, `handoffNoticeVariables`, `handoffNoticeDelivery` (`renderTemplateBody`) |
| Resume / new due date hands a declined or overdue-stopped client back to the agent | `api/workspace.ts` (paused route), `DOC/router.ts` (due-date route) · `queries/clients.ts` · `clearHandedOff`, `isHandedOff` |
| `email.accountant_sent` / `email.accountant_failed`: the platform email to the accountant (goal complete, claimed documents, verification problem, overdue), recorded in full on the trace (kind, to, subject, body, provider id, or the error) | `DOC/notifyAccountant.ts` · `sendToAccountant` (`DOC/notifyAccountantCore.ts` · `sendToAccountantWith`) |
| `ask_team` rules (openspec `team-questions`): once per run, before the run's message (the holding note), a non-blank question, never while a question is open, a cited message must be a real inbound | `DOC/decisionJudge.ts` · `judgeAskTeam` → `DOC/decisionSchema.ts` · `validateTeamQuestion` (open question in the context: `DOC/plan.ts` · `openTeamQuestionOf`) |
| Who answers: the client's stored tax advisor when matched (accountant / staff), else the accountant | `DOC/teamQuestions.ts` · `teamQuestionAddressee` (`accountantName`) |
| `ask_team` step: store the question (one open per client, DB-enforced), record the step, email the addressee (kind `team_question`, fire and forget) — before the holding message is scheduled | `DOC/plan.ts` · `applyAskTeam` (`queries/teamQuestions.ts` · `insert`; `DOC/toolStepDetails.ts` · `askTeamDetail`; `DOC/notifyAccountant.ts` · `sendTeamQuestionEmail`, text `DOC/teamQuestions.ts` · `teamQuestionEmail`) |
| Is an open question due for a reminder (two business days since it was asked or last reminded)? | `DOC/teamQuestions.ts` · `teamQuestionReminderDue` |
| The 09:00 reminder job (openspec `wait-for-team-answer`): on a business day, for every due open question of a live, pending, unpaused client — claim, email the addressee (kind `team_question_reminder`), give the claim back on a failed send | `queue/overdueScanWorker.ts` · `ensureTeamQuestionReminderScheduler`, `overdueQueueJobKind` → `DOC/teamQuestionReminderSend.ts` · `runTeamQuestionReminderScan` (`DOC/teamQuestionReminder.ts` · `runTeamQuestionReminderScanWith`, `sendTeamQuestionReminderWith`, `teamQuestionReminderBlock`; `queries/teamQuestions.ts` · `listOpenForReminder`, `claimReminder`, `releaseReminder`; `DOC/notifyAccountant.ts` · `sendTeamQuestionReminderEmail`, text `DOC/teamQuestions.ts` · `teamQuestionReminderEmail`, `teamQuestionDaysWaiting`) |
| QUESTIONS TO THE TEAM prompt section (the last stable section): each question open / answered / handled directly (last five, newest first) | `DOC/prompt.ts` · `buildTeamQuestionsSection` |
| A person closes the question on the questions tab (answer to relay, or "I answered the client myself" + note): first closing stands (409 for the second), `team_question.closed` audit, client update, one planner cycle under the lock (quiet for a paused / completed / declined client) | `api/workspace.ts` · close route handler (`queries/teamQuestions.ts` · `close`; viewer allow-list `api/viewerAccess.ts` · `viewerMayRequest`) |
| Delivery status of an accountant email, read live from Resend for the step modal | `api/llmAdmin.ts` · `adminGetStepEmailStatus` (`resend/deliveryStatus.ts` · `emailDeliveryStatus`) |
| The message judge (openspec `message-judge`): after `judgeMessage` passed and before the message is scheduled, a second model reads the message, the planner input and the calls of the run, and answers the fixed judgments (`grounded`, `asks_open_only`, `reports_file_results`) in one `message_judge` call; the gate `validate_message_judge` keeps a failed judgment only with a reason and a quote that is found; by the mode of the agent type (`off` / `record_only` / `blocking`) a kept failure refuses the call like a code rule, at most two refusals per run; a judge that does not answer never stops the message; the turn's `validate_message` row lists the check `message_judge` | `DOC/plan.ts` · `runTerminals` → `judgeReply` → `SH/messageJudge.ts` · `judgeDraft` (`askMessageJudge` → `buildMessageJudgeCall`; `SH/messageJudgeRules.ts` · `validateMessageJudge`; `outcomeOf`; `SH/checks/planner/messagePassesJudge.ts`; `callsBeforeMessage`; `messageJudgeCheck`; mode: `llm/modelSettings.ts` · `getMessageJudgeMode`) |
| `send_whatsapp_text` / `send_whatsapp_template` terminal call: the window and template rules and the send time judged (`judgeMessage`), then the message judge (the row above), the send time rolled off weekends and chagim, `asap` resolved to now + 1 s, the draft scheduled, the run ended; the step records the requested and the scheduled time, the roll, the draft id, the template name and variables, and whether the message shared a turn with a tie (`beforeVerdict`) | `DOC/plan.ts` · `runTerminals` → `scheduleReply` (`SH/sendAtGuard.ts` · `rollBlockedSendAt`, `resolveSendAt`; `orchestration/scheduleDraftMessage.ts` · `scheduleDraftMessage`; `sendMessageDetail`) |
| `document_fetch`: judged when called (`judgeDocumentFetch`), kept pending, applied with the run's message or the goal completion; the step records the action and whether a fetch context took it | `DOC/plan.ts` · `runDocumentFetch` → `documentFetchDecisionOf` → `DOC/documentFetch/flow.ts` · `applyDocumentFetchAction`; `DOC/plan.ts` · `recordDocumentFetchStep` (`documentFetchDetail`) |
| The fetch site refuses the login because the ID number and the phone number do not match its records (openspec `fetch-login-details-mismatch`): the session fails with that reason, the client is told, the next run's fetch state is `failed_details_mismatch` and only `client_agreed` is allowed | `browserRunner/altshulerShaham.ts` · `waitForOtpScreenOrRefusal` (`altshulerLoginDialog.ts` · `classifyAltshulerLoginDialog`) → `browserRunner/providerTypes.ts` · `stepFailureCode` → `DOC/documentFetch/types.ts` · `runnerStepErrorFor`, `failedPromptState` → `DOC/documentFetch/runner.ts` · `runStartLogin` (`providers.ts` · `detailsMismatchMessage`) → `DOC/decisionSchema.ts` · `allowedDocumentFetchActions` |
| A website login is about to start: through the proxy or directly? The admin's stored choice for that site, else the default (proxy only for a site with a proxy variable of its own); decided once per session and sent to the browser runner (openspec `admin-fetch-proxy-toggle`) | `DOC/documentFetch/runner.ts` · `runStartLogin` → `DOC/documentFetch/fetchRoute.ts` · `resolveFetchRoute` (`fetchRouteRules.ts` · `routeFor`, `browserRunner/protocol.ts` · `defaultRoute`) → `browserRunner/launch.ts` · `launchOptionsFor` |
| Legacy trace rows `apply_*`, `send_reply`, `withhold_reply` (written before the per-tool steps): still rendered, no writer | `web/src/components/stepSummary.ts`, `stepGlyph.ts` |
| The scheduled send actually goes out | `queue/sendMessageWorker.ts` · `onScheduledSend` → `sendWhatsAppDraft` |
| What follows a delivered message? A planner type waits the after-send delay (next row); a type with fixed follow-ups schedules its weekly reminder at once, unless a client turn is queued (openspec `weekly-reminder`) | `orchestration/planAfterDelivery.ts` · `planAfterDelivery`; after a restart `queue/replanWorker.ts` · `recoverLostReminder` |
| After a delivered send, the next plan waits the after-send delay (the admin-set value, else `AFTER_SEND_PLAN_DELAY_SECONDS`); a client reply inside it replaces the wait with the normal turn, a send that did not go out re-plans at once | `queue/sendMessageWorker.ts` · `onScheduledSend` → `orchestration/requestReplan.ts` · `requestReplanAfterSend` (`orchestration/inboundTurnCore.ts` · `createAfterSendReplanRequester`) → `queue/replanWorker.ts` · `onReplan` |
| The three waits of the conversation (quiet window, maximum wait, after-send delay) are the admin-saved values from the settings page, each falling back to its env variable; read per decision, no restart | `orchestration/timingSettings.ts` · `getMessageTiming` (`orchestration/timingRules.ts` · `resolveMessageTiming` / `validateMessageTiming`); `api/admin.ts` · `adminGetMessageTiming` / `adminSetMessageTiming` |
| Who writes the next message of a type with fixed follow-ups (openspec `weekly-reminder`): the planner when something waits for an answer, else code — the intro before first contact, the weekly reminder after it | `DOC/weeklyReminderSend.ts` · `planNextMessage` (`loadReminderState`) → `DOC/weeklyReminder.ts` · `nextStep` |
| When the reminder leaves: the future reminder the agent created, else 7 days after the last message, in working hours; no weekly one while the agent stopped them | `DOC/weeklyReminderSend.ts` · `scheduleReminder` (`DOC/weeklyReminder.ts` · `reminderTime`; `shared/sendAtGuard.ts` · `nextBusinessMoment`) |
| Fill the approved template and store it as the scheduled message; a missing template, number or name → the failed state with its reason | `DOC/weeklyReminderSend.ts` · `scheduleFixedMessage` (`DOC/weeklyReminder.ts` · `fixedMessage`, `fixedMessageTemplate`; `orchestration/fixedMessageError.ts`) |
| The reminder tools of a run (`create_future_reminder`, `remove_future_reminder`, `stop_weekly_reminders`): each judged and applied at once — on the client, or on the open question | `DOC/plan.ts` · `runReminderTools`, `setFutureReminder`; `DOC/decisionJudge.ts` · `judgeReminderTool` → `DOC/weeklyReminder.ts` · `judgeCreateReminder`, `judgeRemoveReminder`, `judgeStopReminders` |
| A planner run starts: the stop of the weekly reminders is cleared; after `wait` the week starts again | `DOC/plan.ts` · `planFollowUp`; `DOC/weeklyReminderSend.ts` · `planAfterWait` |
| What the workspace shows: "processing" while a processing stamp is fresh (webhook, file analysis, verification batch, the worker's wait for work), "drafting" while a drafting stamp is fresh (the planner, a manual redraft, the follow-up cycle after verification), nothing while a run is only queued (quiet window, after-send wait), stuck/failed/held as before | `web/src/components/turnActivity.ts` · `resolveTurnActivity`; stamps `db/queries/clients.ts` · `markProcessingStarted` / `clearProcessing` / `markDraftingStarted`; `orchestration/inboundTurnRules.ts` · `waitKindOf`; `api/workspace.ts` GET client → `orchestration/requestReplan.ts` · `queuedReplanUntil` |
| During that wait the workspace shows the client as silent, not drafting: the client read serves the wait's due time and the timeline ends at the delivered message (no placeholder, no stuck notice); the page refetches when the wait is due | `api/workspace.ts` · GET `/clients/:id` → `orchestration/requestReplan.ts` · `afterSendWaitUntil` (`orchestration/inboundTurnCore.ts` · `afterSendDueAt`) → `web/src/components/ClientView.tsx` · `waitingAfterSend` |
| First delivered message starts the collection window: the client's due date = local delivery date + `collection_window_days`, unless a date is already set | `queue/sendMessageWorker.ts` · `onFirstContact` → `DOC/collectionWindow.ts` · `startCollectionWindow` (`dueDateFromWindow`, `clients.setDueDateIfAbsent`) |

## E. The document check (one document)

Chart: Notion "File handling", "Steps 5 to 7 in detail". Step 1
(the planner ties the file) is D; step 12 (the planner tells the client) is F.

| Chart step | File · function |
| --- | --- |
| The check | `DOC/verifyDocument.ts` · `verifyCollectedDocument` |
| Guards: kill switch, no longer collected, already stalled | `DOC/verifyDocument.ts` · `loadCollectedDocument` |
| 2. The code finds the type of that document | `DOC/verifyDocument.ts` · `documentTypeRules` → `DOC/documentTypes/index.ts` · `documentTypeSpec` (one module per type, `DOC/documentTypes/<type>.ts`; `generic.ts` for ad-hoc rows) |
| 3. Can the code check this file? | `DOC/verifyDocument.ts` · `loadCheckableFile` (`SH/fileEvidence.ts` · `isQuarantined`; `DOC/analyzeFile.ts` · `isAnalyzable`) |
| 4. The code fills the type's prompt with the row's values | `DOC/extractionCall.ts` · `buildExtractionCall` → `fillExtractionPrompt`, `paperContext` (the prompt and the schema are the module's `prompt` / `jsonSchema`) |
| 5. `file_content_extraction`: the model reads the data from the file | `DOC/verifyDocument.ts` · `extractDocumentData` |
| 6. Did the model find attack text? | `DOC/verifyDocument.ts` · `stallOnAttackText` |
| 7. `verify_extraction`: the code gate compares the data with known facts | `DOC/verifyDocument.ts` · `checkExtractedData` → the module's `verify` (pure; one helper per check in `DOC/verifyChecks.ts`: `legibleCheck`, `expectedTypeCheck`, `identityChecks`, `asOfDateCheck`, `notExpiredCheck`, `amountsCheck`, `typeFieldsCheck`, `periodCoversValuationDateCheck`, folded by `verdictOf`); id on file `clientIdOnFile`; step row `recordVerifyExtractionStep` |
| Who does the document belong to? (chart B, over the owner parties) | `DOC/spouseIdentity.ts` · `resolveDocumentOwners` → per person `resolveParty` → `chooseSpouseToAdopt` |
| Spouse adopted from an owner's printed id | `DOC/verifyDocument.ts` · `adoptSpouseFromDocument` (`DOC/spouseIdentity.ts` · `mergeSpouse`) |
| 8. All checks passed? 9. Third failure in a row? | `DOC/verifyDocument.ts` · `applyVerdict` |
| 10. The document is approved | `DOC/verifyDocument.ts` · `approveDocument` |
| 11. The document opens again | `DOC/verifyDocument.ts` · `reopenDocument` |
| 13. The accountant gets an email and takes over | `DOC/verifyDocument.ts` · `stallAfterRepeatedFailures`, `stall` |
| A batch of documents, one after the other | `DOC/verifyDocument.ts` · `verifyBatch` → `DOC/verifyBatchRules.ts` · `runVerificationBatch` |
| Several fetched files for one document: each is checked (steps 2 to 7) until one passes; none passes → the first failed file reopens it | `DOC/verifyDocument.ts` · `verifyCollectedDocumentFiles` (`checkOneFile`) → `DOC/verifyBatchRules.ts` · `decideAcrossFiles` |

### The admin's repair of rows that were never checked (openspec `tied-rows-repair`)

Before commit `2b6eed4` a `tie_file` without `mark_collected` attached the
file and left the row pending with no check. The repair runs the same check
(steps 2 to 13 above) on those rows. It starts no planner run and sends
nothing; each client's next ordinary planner run sees the new row states.
The old tie also left a newer file unchecked on a row an earlier check had
rejected. The repair takes those rows too (openspec change
`repair-newer-unchecked-file`): it checks only the files that arrived after
the rejection, never the rejected file again.

| Step | File · function |
| --- | --- |
| Admin presses "check now" on `#/settings` (`POST /api/admin/tied-rows-repair`, answers 202; `GET` returns the state and the preview) | `api/admin.ts` · `adminStartTiedRowsRepair`, `adminGetTiedRowsRepair` |
| May it start? Kill switch on / a repair running / nothing to check → refused | `DOC/tiedRowsRepairCore.ts` · `startRepair` → `DOC/tiedRowsRepairRules.ts` · `refuseRepairStart` |
| Which clients may have such a row (live, declaration open; paused and test clients included): a row with no check result, or with a rejection older than an analysed file on it | `db/queries/clients.ts` · `listOpenWithUncheckedTiedRows` |
| Which rows of a client: pending (or collected), an analysed readable file of a readable type attached, and either no check result, or a rejection (not handed to the accountant) with at least one such file that arrived after it — then only those newer files; newest file first | `DOC/tiedRowsRepairRules.ts` · `repairTargets` (`rejectionOf`) |
| The rows and clients a press would take (the number on the page) | `DOC/tiedRowsRepairCore.ts` · `previewRepair` |
| The walk: client after client, row after row, state saved after every row; stops on the kill switch or a provider hold | `DOC/tiedRowsRepairCore.ts` · `runRepair` |
| One row, under the client lock: decide again, mark collected, run the check | `DOC/tiedRowsRepairCore.ts` · `repairOneRow` → `DOC/verifyDocument.ts` · `verifyCollectedDocumentFiles` (not `verifyBatch`: no "processing" stamp) |
| The check gave no result (threw, skipped, provider held) → the row is pending again as the repair found it: unchecked, or still carrying its earlier rejection | `DOC/tiedRowsRepairRules.ts` · `repairBaseline` → `db/queries/clientDocuments.ts` · `revertUncheckedToPending` |
| The client's rows are done: one `repair.tied_rows_checked` step (admin as actor, every row with its outcome), monday status column synced | `DOC/tiedRowsRepairCore.ts` · `finishClient` → `DOC/tiedRowsRepair.ts` · `recordRepairStep` |
| The state of the run (`app_settings` key `tied_rows_repair`); a running state with no progress for 10 minutes reads as stopped | `DOC/tiedRowsRepair.ts` · `realRepairDeps` (`readState`, `saveState`); `DOC/tiedRowsRepairRules.ts` · `effectiveRepairState`, `countOutcome` |

## F. The reply after a check

| Step | File · function |
| --- | --- |
| Inside a planner run: verify the turn's ties, answer each with its verdict, continue the loop | `DOC/plan.ts` · `runTies` |
| Which rows of a fund site's reports page does a download take (openspec `pension-all-year-files`)? Every report of the tax year; a row is dropped only for a listed reason — another year, a quarterly or part-year report (`isPartYearReportName`), a detailed report (`isDetailedReportName`), a health or dental section (`isHealthSectionName`). Each site has one pure choice that answers the taken rows and the dropped rows with their reasons, and the runner logs both | `src/browserRunner/reportNames.ts`; `src/browserRunner/altshulerTabs.ts` · `chooseAltshulerReports`; `src/browserRunner/phoenix.ts` · `choosePhoenixRows`; `src/browserRunner/meitav.ts` · `chooseMeitavRows`; `src/browserRunner/migdal.ts` · `chooseMigdalRows`; `src/browserRunner/menora.ts` · `chooseMenoraRows`; `src/browserRunner/harel.ts` · `isHarelFullReport` |
| ↳ which places of the site are searched? Stage one of a download. The download code also writes a kind from the place, which the delivery does not read: what a file is, is decided from its text (the rows of `classifyFetchedFiles` below). A known place gives its kind; a place that does not say what its files are gives the kind `other` (`OTHER_KIND`); every file carries its place (`siteGroup`). Altshuler Shaham: every tab the page shows, never the area "דוחות תקופתיים – פסגות". Harel: the sections "גמל והשתלמות", "פנסיה", "פוליסות חיים". Migdal: the one report type "דוח שנתי מקוצר", for every product except health. Menora: one filter, the sectors "פנסיה", "גמל והשתלמות" and "ביטוח חיים". Meitav: every card. Phoenix: every sector except health | `src/browserRunner/altshulerTabs.ts` · `altshulerTabsToWalk`, `altshulerKeyOfTab`, `isPsagotAreaName`; `src/browserRunner/harel.ts` · `resolveHarelSectors`; `src/browserRunner/migdal.ts` · `migdalReportTypes`, `migdalProducts`, `migdalKindOfProduct`; `src/browserRunner/menora.ts` · `menoraSectorsToTick`, `menoraKindOf`; `src/browserRunner/meitav.ts` · `meitavKindOf`; `src/browserRunner/phoenix.ts` · `phoenixKindOfSector` |
| ↳ which page of the Phoenix list is open? The page-bar button whose number is bold, else the one with a border; a list of several pages with no open page fails the download | `src/browserRunner/phoenix.ts` · `pagerOf` |
| ↳ a search of a later report type of a download failed after files were downloaded: are the files kept? Yes; the runner stops searching and answers the files with the failed searches, and the delivery writes them on its step. No site has a later report type today (Migdal searches one type since 2026-12-26), so every failed search fails the download | `src/browserRunner/migdal.ts` · `failureKeepsFiles`; `src/browserRunner/providerTypes.ts` · `noteFailedSearches`, `failedSearchesOf` → `DOC/documentFetch/types.ts` · `failedSearchesOf` |
| ↳ is every card of the Meitav reports page in a step picture? The runner scrolls to the last card until no new card appears, records the picture of the whole page, and records one more picture for each card that picture does not hold | `src/browserRunner/cardShots.ts` · `shotEveryBox`, `boxesOutsidePicture`, `boxesInWindow`, `nextBoxToShow` |
| ↳ the daily cleanup meets step evidence older than the retention window: is it deleted? Yes, except the evidence of the Meitav reports page (step names `meitav-06…`, `meitav-07…`), which is kept for good | `DOC/documentFetch/stepEvidence.ts` · `cleanupExpiredEvidence`, `isPermanentEvidenceKey` |
| ↳ the download read lists of choices on the reports page (Migdal: report type, product per report type, year; Meitav: the years, and every card with its reports — `src/browserRunner/meitav.ts` · `meitavSiteLists`): are their options kept? Yes; the runner sends every list with the answer, cut to fixed limits, and the delivery writes one line per list on the first step about the downloaded files (`document_fetch.files_filtered` when the site filters, else `document_fetch.document_delivered`). A Migdal download with no file names the product options in its error | `src/browserRunner/protocol.ts` · `boundedSiteLists`, `siteListLine`; `src/browserRunner/providerTypes.ts` · `noteSiteLists`, `siteListsOf`; `src/browserRunner/migdal.ts` · `productListName`, `productListsText` → `DOC/documentFetch/types.ts` · `noteSiteLists`, `siteListsOf`, `siteListsDetail` |
| Which downloaded files go on through the delivery of a site that keeps only capital declaration files (all six fund sites; a client of the capital declaration agent only)? The files whose text holds the words "אישור מס להצהרת הון" — each line is tried as read, with its words reversed and with its letters reversed. A file without the words, a file with no readable text and a second file with the same bytes are dropped before any model call and are never stored; no file kept ends the session as "no documents on the site"; step `document_fetch.files_filtered`, one entry per downloaded file | `DOC/documentFetch/deliver.ts` · `deliver` → `DOC/documentFetch/keepCapitalDeclarationFiles.ts` · `keepCapitalDeclarationFiles`, `filesFilteredDetail` → `DOC/documentFetch/capitalDeclarationText.ts` · `holdsCapitalDeclarationCertificate` (`lineReadings`, `textHoldsWords`) |
| What is each file a fund site handed over? Stage two of every download, the same on the six fund sites: code classifies every file from its text with the rules of its site, before any list item is chosen. The kind and the place the download code wrote decide nothing, and no model is called. One step `classify_fetched_file` per file (openspec `document-fetch`) | `DOC/documentFetch/deliver.ts` · `deliver` → `DOC/documentFetch/classifyFetchedFiles.ts` · `classifyFetchedFiles` → `src/agents/shared/pdfText.ts` · `pdfPageTexts` (the text of each page, `pdfjs-dist`) |
| ↳ which rules read the file? The rules of its own site, one file of rules per site, named by the provider (`classifyFiles`). Rules are given the text of the pages, the page count and the account number only | `DOC/documentFetch/classifiers/index.ts` · `SITE_CLASSIFIERS`; `DOC/documentFetch/classifiers/types.ts` · `FetchedClassifier`, `ClassifierFile` |
| ↳ Phoenix: "ללא מרכיב חיסכון" or the title "אישור מס על תשלום פרמיה" (life insurance with no savings, decided first); the title "אישור מס עבור <product>"; the line "שם קרן הפנסיה" or the title "דוח שנתי לעמית בקרן הפנסיה" (a pension fund); the line "שם חברת הביטוח" with "אישור מס להצהרת הון", or "ביטוח חיים הכוללות חיסכון" (managers insurance). Marks of two products give no answer | `DOC/documentFetch/classifiers/phoenix.ts` · `classifyPhoenixFiles` → `DOC/documentFetch/classifiers/marks/siteMarks.ts` · `oneProductAnswer` |
| ↳ Harel: the marks of Phoenix; and a file with no mark takes the product of the other files of the same account number, when they name one product (the short report next to the tax certificate) | `DOC/documentFetch/classifiers/harel.ts` · `classifyHarelFiles` |
| ↳ Menora Mivtachim: its files print no "אישור מס עבור" title, so that title is no mark here. The title "דוח שנתי לעמית ב<product>", the line "שם קרן הפנסיה", and the insurance marks | `DOC/documentFetch/classifiers/menoraMivtachim.ts` · `classifyMenoraFiles` |
| ↳ Migdal, Meitav: both fund titles, the line "שם קרן הפנסיה", and the insurance marks | `DOC/documentFetch/classifiers/migdal.ts` · `classifyMigdalFiles`; `DOC/documentFetch/classifiers/meitav.ts` · `classifyMeitavFiles` |
| ↳ Altshuler Shaham (one PDF per site tab; the "גמל" file holds three funds): the fund product of every page from its title, "דוח שנתי לעמית ב<product>" or "אישור מס עבור <product>"; a page with no title belongs to the page before it; page order is never used. One product: the file is that product. Several: the answer is the pages of each product | `DOC/documentFetch/classifiers/altshulerShaham.ts` · `classifyAltshulerFiles` → `DOC/documentFetch/classifiers/marks/fundTitles.ts` · `fundPartsOfPages` (`fundTitlesOfPage`) → `DOC/documentFetch/fundProduct.ts` · `fundProductOfWords` |
| ↳ which words are a title? A line is tried as read, with its letters reversed and with its words reversed. Only the product words of a title are kept; a line that names a fund ("שם קופת הגמל") never decides | `DOC/documentFetch/classifiers/marks/fundTitles.ts` · `fundTitlesOfPage`; `DOC/documentFetch/classifiers/marks/siteMarks.ts` (the marks, one key each) |
| ↳ one product: which kind is the file delivered under? Study fund → `study_fund_annual`; provident fund, investment provident fund and pension fund → `pension_annual`; managers insurance → `life_insurance_annual`. Life insurance with no savings, and a product the provider has no type for (managers insurance for a list with no such type), are left out: not stored, not attached, not counted | `DOC/documentFetch/classifyFetchedFiles.ts` · `kindOfProduct`, `classifyFetchedFiles` |
| ↳ several products: the file is cut into one file per product. A cut that fails leaves no part, and the file is not recognised | `DOC/documentFetch/classifyFetchedFiles.ts` · `classifyFetchedFiles` → `DOC/pdfPages.ts` · `cutPdfPages` |
| ↳ no answer (no readable text, no mark, marks of two products, a failed cut): the file is not recognised. It is stored with the status `not_needed`, attached to no item, left out of the confirmation, the email and the file checks, and its step is a warning. No model reads it and its place on the site is not used | `DOC/documentFetch/deliver.ts` · `deliver` (`storeUnrecognised`) |
| ↳ no file was classified or cut, and at least one was not recognised: the files are stored on no message, and the session ends as "no documents on the site" with a text that says files were downloaded and none was recognised | `DOC/documentFetch/deliver.ts` · `deliver` → `NoDocumentsOnSiteError` |
| ↳ what does the step of a file show? Every mark of the site's rules as found or not found (`checks`), the product of each page, the decision, how it was decided (own marks, another file of the account, cut from another file), the place on the site (shown only) and the list item. On the stored file; on the session for a file that is left out | `DOC/documentFetch/fetchedClassificationDetail.ts` · `classificationStepDetail`, `cutPartStepDetail` → `DOC/documentFetch/deliver.ts` · `recordClassification` |
| ↳ how is one real file read by hand? `npm run classify-fetched -- <site> <file.pdf>` prints the marks and the answer with the same rules | `scripts/classifyFetchedPdf.ts` |
| Which list item did the title of a downloaded file name (two items of one kind at the same site: a pension fund and a קופת גמל להשקעה)? The one live item of the site and kind whose name holds the product words of the title; else none. A file decided by a mark that is no title names no item | `DOC/documentFetch/fetchedRows.ts` · `readNamedRow` |
| Is managers insurance a product of this download? Only at the four insurance companies (Phoenix, Harel, Menora, Migdal), and only for a client whose own list has that type; a list item counts as managers insurance when its name names the company and "ביטוח מנהלים" or a policy (never a home contents policy), and such an item is no pension item of the site | `DOC/documentFetch/providers.ts` · `specForProfile` (`withoutManagersInsurance`), `managersInsuranceType`, `namesManagersInsurance` |
| Which of the client's two pension funds is a pension fund file (a comprehensive fund, or a supplementary fund: a fund name with "משלימה" or "כללית")? Read by code from the fund name line or the report title, only when the list holds two live pension items of the site; the file then goes to the item of its own fund, when exactly one item names the supplementary fund | `DOC/documentFetch/deliver.ts` · `deliver` → `DOC/documentFetch/pensionFundOfText.ts` · `pensionFundOfText`, `namesSupplementaryFund` → `DOC/documentFetch/fetchedRows.ts` · `pensionFundTargetRow` |
| ↳ store a cut file: the original (status `split`, no list item) and each part as its child file (its pages, status `not_needed`); when a part cannot be stored, no part stays and the original is kept whole with no list item | `DOC/documentFetch/deliver.ts` · `storeFetchedFile`, `storeFundParts` |
| Which list item is an Altshuler Shaham file or part tied to? The item that names the part's product; else, for a provident / investment provident part, the item of the other of the two when the download holds no part of that item's own product; else a general "גמל ופנסיה" item (never for a study fund part); else none (Altshuler Shaham, whose items name one fund product each) | `DOC/documentFetch/fetchedRows.ts` · `fundPartTargetRow` |
| Which list items does a delivery of fund parts create (a fund the site holds and the list lacks)? One item per product, on the open row of the product's catalog type or next to a settled one; none when the list has no row of that type | `DOC/documentFetch/fetchedRows.ts` · `planFundPartRows` (`fundItemName`) |
| Which list item a downloaded file is tied to when the read named none (several Form 106 items: the one naming the file's employer / pension payer) | `DOC/documentFetch/fetchedRows.ts` · `fetchedTargetRow` |
| After a website fetch delivered documents: verify, then one cycle | `DOC/documentFetch/deliver.ts` · `deliver` → `DOC/verifyDocument.ts` · `verifyBatchAndReplan` |
| The run after a fetch-delivery batch is an ordinary run: it may tie other files, each verified inside the run | `DOC/plan.ts` · `runTies` |
| 12. The planner tells the client the result — the tie's result text inside the run (planner ties), or the FILE CONTENT VERIFICATION RESULTS section (a fetch batch, and every result of an earlier run that the client has not heard) | `DOC/plan.ts` · `runTies` (`tieResultText`) / `buildPlannerPrompt` (`verificationResultsForPrompt`) → `scheduleReply` |
| Which verification results has the client not heard yet? Every stored record written after the agent's last delivered message, oldest first, at most 10; from the run hint only the outcomes that leave no record (skipped, error) | `DOC/verifyBatchRules.ts` · `lastDeliveredOutboundAt`, `resultsAwaitingDelivery` → `promptResultsAwaitingDelivery` (names, reasons, proven facts) |

## G. Around every LLM call (all stages)

Every `runLlmCall` goes through one retry loop. When the model's provider is
Anthropic or OpenAI, the provider adapter changes the request before sending
and (Anthropic) the answer on the way back; both are code steps of the
client's trace and the call row keeps the request as sent
(`llm_calls.request.sent`). Gemini sends the request as declared: no steps,
no sent copy.

| Step | File · function |
| --- | --- |
| The code computes what the adapter will send (schema / tools as the provider receives them, `temperature` left out) | `llm/wireRequest.ts` · `translationOf` (`llm/anthropicSchema.ts` · `toAnthropicSchema`; `llm/toolTransport.ts` · `toAnthropicTools`, `toOpenAiTools`) |
| `translate_request`: the trace step listing what changed (null options removed, fields dropped from `required`, keywords stripped, request fields left out, tools strict) | `llm/generate.ts` · `generateWithRetryDetailed` → `llm/wireRequest.ts` · `translateStepOf`, `translationStepDetail` |
| The adapter sends exactly that copy | `llm/anthropic.ts` · `generateContentAnthropic`; `llm/openai.ts` · `generateContentOpenAI` (both read `sentRequestOf`) |
| The call row stores the declared request plus the sent copy | `llm/generate.ts` · `recordCall` → `llm/requestLog.ts` · `requestForLog(request, sent)` |
| Anthropic only: the adapter puts null back into every nullable field the model left out, and marks the paths on the response | `llm/anthropicSchema.ts` · `restoreOmittedNulls` (`restoredFields`) |
| `restore_answer`: the trace step listing the filled paths (recorded after the call row, so the trace reads translate → call → restore) | `llm/generate.ts` · `recordCall` → `llm/wireRequest.ts` · `restoreStepOf` |
| Steps are recorded only for a DB-logged call of a client (never for the evals harness) | `llm/wireRequest.ts` · `traceStepsEnabled` |

Each stage may have a **backup model** on another provider (openspec
`llm-model-settings`; set per agent type on the models tab of
`#/agents/:agentType`, openspec `agent-type-model-settings`). With one set, the
primary gets one attempt and one retry; when it still did not answer, the
same request goes to the backup with the full retry loop.

| Step | File · function |
| --- | --- |
| The code finds the agent type of the call from its instance, then that type's model for the stage | `llm/modelSettings.ts` · `agentTypeOfInstance`, `getGeminiModel` |
| The code resolves the stage's backup for that agent type (null when none, unavailable, or on the primary's provider) | `llm/modelSettings.ts` · `resolveBackupModel` (`llm/modelCatalog.ts` · `backupConflict`) |
| Primary attempted with a cap of 2 attempts when a backup exists; a pinned model (evals harness) never falls back | `llm/llmCall.ts` · `runWithBackup` → `llm/generate.ts` · `generateWithRetryDetailed(request, log, maxAttempts)` |
| Was it the provider that failed? (API error of any status, timeout, network — never the budget stop) | `llm/generate.ts` · `isProviderFailure`, `failureReasonOf` |
| `fallback_model`: the trace step naming the primary, the backup, their providers and the failure reason (between the primary's error row and the backup's call row) | `llm/llmCall.ts` · `runWithBackup` → `llm/wireRequest.ts` · `fallbackStepOf` |
| The same request on the backup, full retry loop, own call row; the result names the backup model | `llm/llmCall.ts` · `runWithBackup` → `llm/generate.ts` · `generateWithRetryDetailed` |
| The admin saves / refuses the pair (backup must be from another provider; a colliding primary change is refused too) | `api/admin.ts` · `adminSetPurposeBackupModel`, `adminSetPurposeModel`, `adminSetModel` (`backupConflictingStage`) |

## H. A model provider outage (openspec `llm-provider-outage`)

| Step | File · function |
| --- | --- |
| Before every call: a held provider gets no request (healthy backup → straight to it; nothing free → refused) | `llm/llmCall.ts` · `runLlmCall` → `llm/outageRules.ts` · `routeUnderHold` |
| After every model of a call failed: does the failure prove an outage kind (billing, auth, quota, rate limit, server, unreachable, budget)? | `llm/outageRules.ts` · `outageKindOf`, `holdsAfterFailures` |
| Open the hold (once): critical alert + platform audit row | `llm/llmCall.ts` · `holdAfterFailure` → `llm/providerOutage.ts` · `openHold` |
| A stage's work stops on the hold: client marked held, one `outage.held` step per turn | `orchestration/outageHold.ts` · `holdClientForOutage` |
| Planner run hits the hold: held, not draft-failed | `orchestration/setFutureMessage.ts` · `setFutureMessage` (catch) |
| Verification hits the hold: the batch aborts | `DOC/verifyBatchRules.ts` · `runVerificationBatch` (`abortOn`); `DOC/verifyDocument.ts` · `extractDocumentData`, `verifyBatchAndReplan` |
| Probe each held provider every `LLM_OUTAGE_PROBE_SECONDS` (admin "retry now" runs the same round) | `queue/outageProbeWorker.ts` · `runOutageProbeTick` → `orchestration/outageRecovery.ts` · `probeAllHolds` → `llm/outageProbe.ts` · `probeProvider` |
| Probe answered: release the hold, recover, report | `llm/providerOutage.ts` · `releaseHold`, `reportRecovered` |
| Recovery per client: re-screen waiting messages, re-analyze held files, re-verify cut-short documents, one replan | `orchestration/outageRecovery.ts` · `createOutageRecovery` (`recoverFromOutage`); `DOC/index.ts` · `rescreenInboundMessage`, `analyzeInboundFile`; `DOC/outageReverify.ts` · `reverifyCollected` |
| Boot: held clients' turns re-requested | `queue/replanWorker.ts` · `recoverLostReplans` |
| The one calm acknowledgement after `LLM_OUTAGE_ACK_AFTER_SECONDS` | `orchestration/outageRecovery.ts` · `acknowledgeHeldClients` |
| Admin: the holds and clients waiting; retry now | `api/admin.ts` · `adminGetLlmOutage`, `adminProbeLlmOutage`; `web/src/components/admin/OutageBar.tsx` |

## I. An accountant's dedicated Anthropic keys (openspec `accountant-anthropic-key`)

An accountant with a dedicated key (main, optional backup) never sends an
Anthropic request on the generic key. When no key of theirs is usable, only
their work waits, by the rules of section H.

| Step | File · function |
| --- | --- |
| Which keys may this request use? (Anthropic + an accountant + a database-logged call; read fresh every time) | `llm/generate.ts` · `keysForCall` → `llm/anthropicKeys.ts` · `resolveAnthropicKeys` (`keyStateOf`) |
| Before a call: no usable key → Anthropic counts as held for this call alone (backup model on another provider, else refused) | `llm/llmCall.ts` · `runLlmCall` → `llm/outageRules.ts` · `holdsForCaller`, `routeUnderHold` |
| The attempts of one request: main key, then backup key, never the generic key | `llm/generate.ts` · `generateWithRetryDetailed` → `llm/keyAttempts.ts` · `runAttempts` |
| Does this failure say something about the key? (refused → now; rate limit → after the retries; else nothing) | `llm/outageRules.ts` · `dedicatedKeyRejectionOf` |
| Set the key aside: audit row, warning alert, critical alert when no key is left | `llm/anthropicKeys.ts` · `setKeyAside` |
| `api_key_switch`: the trace step naming the two keys (last 4 characters) and the reason | `llm/wireRequest.ts` · `keySwitchStepOf` |
| No key left during a call: the held error; the stage's backup model on another provider takes the request when there is one | `llm/generate.ts` (`heldError`) → `llm/llmCall.ts` · `runWithBackup` (`isAccountantKeysHeld`) |
| The deferred planner run waits while this client's accountant has no usable key | `queue/replanWorker.ts` → `orchestration/outageRecovery.ts` · `plannerHeld(clientId)` (`plannerRouteHeld`) |
| Check a key with one minimal call (before a save, on the probe tick, on "check again"); an answered check is one `key_check` call row | `llm/anthropicKeyCheck.ts` · `checkAnthropicKey` (`keyCheckFailureKind`) |
| Every probe tick: check each set-aside key; a key that answers is used again | `queue/outageProbeWorker.ts` · `runOutageProbeTick` → `orchestration/outageRecovery.ts` · `probeSetAsideKeys` |
| The accountant can call Anthropic again: recover their waiting clients (the order of section H), one alert with the counts | `orchestration/outageRecovery.ts` · `recoverAccountantIfFree` → `recoverAccountant` |
| After an Anthropic provider hold clears: clients of a key-held accountant stay held | `orchestration/outageRecovery.ts` · `realRecoveryDeps.heldClients` |
| Admin: read, save, remove, check a key; the bar line of a key-held accountant | `api/anthropicKeysAdmin.ts` · `adminGetAnthropicKeys`, `adminSaveAnthropicKey`, `adminRemoveAnthropicKey`, `adminCheckAnthropicKey`; `web/src/components/admin/AnthropicKeysCard.tsx`, `OutageBar.tsx` |

## J. The fixed questionnaire of the annual report (openspec `questionnaire-conversation`)

Code asks the 28 questions one by one, with buttons, a list or a form. Work as
an employee, a pension, a business, deposits as self-employed, life insurance,
securities and grants are each asked about one person: the client, and then
the spouse of a married client, directly after (openspec
`split-employee-pension-question`).
The planner runs only for what the client writes in their own words. The next
message is computed from the stored answers every time; no "current question"
is stored. `AR` = `agents/annualReport/`.

| Step | File · function |
| --- | --- |
| The questions in order, with their options, when each is asked and which document types it decides | `AR/questions.ts` · `ANNUAL_REPORT_QUESTIONS` |
| What comes now: a question, the summary, "what should be corrected?", or nothing (approved) | `AR/questionnaire.ts` · `questionnaireStep` (`stepOf`), `dueQuestions`, `isDue` |
| Is this inbound message an answer code can read? | `AR/questionnaireInbound.ts` · `handleQuestionnaireInbound` → `answerByCode` (`webhook/interactiveReply.ts` · `tappedIdOf`, `formReplyOf`; `AR/questionnaire.ts` · `readReply`: `readTapId`, `matchTyped`, `matchNumbers`, `checkChoice`) |
| The decline button of the intro | `AR/questionnaireInbound.ts` · `handleQuestionnaireInbound` → `DOC/clientDecline.ts` · `handleClientDecline` (with a short acknowledgement while the questionnaire is open) |
| A tap or a form after the approval goes to the planner, with the topic of its question written before the choice | `AR/questionnaireInbound.ts` · `nameTheQuestion` (`AR/questionnaire.ts` · `chosenHe`) |
| `record_tapped_answer`: store the answer; the readable text replaces the body of a form reply; a changed answer takes back "something is wrong" | `AR/questionnaireInbound.ts` · `storeTap`, `recordTapStep` |
| Send the next message after a tap, unless the client is paused or a message in the client's own words still waits for the planner | `AR/questionnaireInbound.ts` · `sendAfterTap` |
| `send_questionnaire_message`: build the message and schedule it at once; its words are fixed, so review mode does not hold it, unless the planner wrote a reply before the question | `AR/questionnaireSend.ts` · `scheduleQuestionnaireMessage` (`loadQuestionnaireState`) |
| Which control: two buttons, a list of four, a form, numbered text, or plain text. A text longer than 1,024 characters (`CONTROL_BODY_MAX`; in practice a long summary) gets no control: it is the numbered text | `AR/questionMessage.ts` · `questionMessage` → `askWith` (`AR/questionnaire.ts` · `numberedText`) |
| How long the planner's reply before the due message may be: 300 characters, less before a long summary, so the whole text fits a plain message of 1,600 | `AR/questionnaire.ts` · `replyMax` |
| Which registered forms may be used: only those whose options still match the code | `AR/questionForms.ts` · `currentForms`, `questionFormHash` |
| Send the question, inside the 24-hour window only; a form WhatsApp refuses becomes the numbered text | `queue/sendQuestion.ts` · `sendQuestion` (from `queue/sendMessageWorker.ts`) |
| The planner ends its run with the next question, after an optional short reply: `ask_next_questionnaire_question` | `DOC/plan.ts` · `askNextQuestion` |
| A run that is due with nothing to answer, while the questionnaire is open and the window is open: the question that is due | `DOC/weeklyReminder.ts` · `nextStep` (`question`), `DOC/weeklyReminderSend.ts` · `planNextMessage` |
| `approve_questionnaire`, once: by the button, or in words through the planner | `AR/questionnaireInbound.ts` · `approveByTap`; `DOC/plan.ts` · `approveInWords` → `AR/questionnaireApproval.ts` · `approveQuestionnaire` |
| Every open line of a type the answers rule out becomes not required | `AR/questionnaireApproval.ts` · `settleRuledOutTypes` (`AR/questionnaire.ts` · `ruledOutTypes`) |
| The fixed thank-you with the tax advisor's details | `AR/questionnaireApproval.ts` · `sendThankYou` (`AR/questionMessage.ts` · `thankYouText`) |
| After the approval the planner asks for the documents | `orchestration/requestReplan.ts` · `requestReplan` → D |
| An admin registers the id of a form per WhatsApp Business Account | `api/questionFormsAdmin.ts` · `adminGetQuestionForms`, `adminSetQuestionForm` |
