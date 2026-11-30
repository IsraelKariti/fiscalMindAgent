## ADDED Requirements

### Requirement: Unsent drafts are never treated as delivered in code rules
Code rules that depend on what was delivered — evidence quotes from client messages, the WhatsApp 24h window, and document-fetch readiness — SHALL ignore unsent drafts.

#### Scenario: Window with an unsent draft
- **WHEN** the client's last message is older than 24 hours and a free-form reply written one hour ago is still an unsent draft
- **THEN** the WhatsApp window is treated as closed and only a template may be sent

## REMOVED Requirements

### Requirement: Unsent drafts never count as delivered messages in code rules
**Reason**: The requirement named the attestation request, which no longer exists. The rule itself continues under "Unsent drafts are never treated as delivered in code rules".
**Migration**: None. The remaining rules (evidence quotes, the 24h window, document-fetch readiness) behave as before.
