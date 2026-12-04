## ADDED Requirements

### Requirement: A hold on Anthropic is about the generic key only
A call that Anthropic rejected on an accountant's dedicated key for a reason that belongs to the key or its workspace (openspec `accountant-anthropic-key`) SHALL NOT open a hold on Anthropic and SHALL NOT refresh the error text of an open hold; the waiting of that one accountant's work is described in `accountant-anthropic-key`. A server error or an unreachable provider on a dedicated key SHALL open the hold as it does on the generic key. The probe of an Anthropic hold SHALL always use the generic key. While Anthropic is held, a call for an accountant with a dedicated key SHALL be treated like every other call: it is routed to a backup model on a free provider or refused as "provider held", and no request is sent with the dedicated key. When the hold clears, the recovery SHALL include the waiting clients of accountants with dedicated keys; a client whose accountant has no usable key SHALL stay held.

#### Scenario: Dedicated keys rejected
- **WHEN** both dedicated keys of an accountant are rejected with a 401
- **THEN** no hold opens on Anthropic, no outage alert names the provider, and calls of other accountants are sent as usual

#### Scenario: Server error on a dedicated key
- **WHEN** a call on an accountant's main key gets a 500 from Anthropic on every attempt and the stage has no backup model
- **THEN** a hold opens on Anthropic with reason kind server error, as for a call on the generic key, and the key is not set aside

#### Scenario: Anthropic held while an accountant has a working dedicated key
- **WHEN** Anthropic is held for a billing problem of the generic key and a stage with no backup model runs for an accountant with a working dedicated key
- **THEN** no request leaves the system and the stage reports "provider held"

#### Scenario: Probe
- **WHEN** the probe of an Anthropic hold runs
- **THEN** its call is sent with the generic key

#### Scenario: Hold clears while an accountant has no usable key
- **WHEN** the Anthropic hold clears and a held client belongs to an accountant whose dedicated keys are all set aside
- **THEN** that client stays held and is recovered later, when one of the accountant's keys works again
