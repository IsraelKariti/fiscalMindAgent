/**
 * The value of {{typed_content}} in the instructions of the text security
 * screen (injectionScreen.ts `SCREEN_PROMPT`) for an agent type that names no
 * other: what kinds of typed content the screen reads. A type whose clients
 * fill no form names its own (collectorProfileTypes.ts `screenTypedContentHe`),
 * so its screen is never told of form answers (openspec
 * `capital-declaration-formless`). In its own file, with no import, so the
 * stage descriptions read it without loading the screen.
 */
export const DEFAULT_SCREEN_TYPED_CONTENT = "תשובות טופס או הודעת צ'אט";
