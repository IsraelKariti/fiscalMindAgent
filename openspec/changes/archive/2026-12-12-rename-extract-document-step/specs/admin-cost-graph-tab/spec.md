## MODIFIED Requirements

### Requirement: Toolbar of controls
The tab SHALL show, above the chart, these controls in this order:
1. **Call type**: a select with "all types" and one entry per distinct call type among the client's calls, labeled as the cost tab labels a type ("Planner", "Extract Document", ...), sorted by the type's total cost descending. Default: all types.
2. **Model**: a select with "all models" and one entry per distinct model among the client's calls, labeled as the cost tab labels a model, sorted by the model's total cost descending. Default: all models.
3. **Date range**: four presets "7 days", "30 days", "90 days", "all", and a pair of date inputs (from, to). Default: all. Picking a preset SHALL set the date inputs to the preset's range (for "all": from the day of the client's first call to the day of the last call) and editing either date input SHALL deselect the presets. A preset of N days SHALL cover the last N local calendar days ending today, inclusive.
4. **Group by**: "day", "week", "month". Default: day.
5. **Measure**: "cost", "calls", "tokens". Default: cost.
A control whose list has a single entry (one call type, one model) SHALL still be shown, with that entry and the "all" entry.

#### Scenario: Type list follows the client's calls
- **WHEN** a client's calls are of types planner (0.03 USD total) and file_content_extraction (0.01 USD total)
- **THEN** the call type select offers "all types", "Planner", "Extract Document" in that order

#### Scenario: Preset fills the dates
- **WHEN** today is 12 November and the admin picks "7 days"
- **THEN** the from date reads 6 November and the to date reads 12 November, and the "7 days" preset is highlighted

#### Scenario: Custom date deselects the preset
- **WHEN** the admin picks "30 days" and then changes the from date by hand
- **THEN** no preset is highlighted and the chart covers the hand-set range
