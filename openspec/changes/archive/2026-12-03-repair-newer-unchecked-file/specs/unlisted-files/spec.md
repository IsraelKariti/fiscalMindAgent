## ADDED Requirements

### Requirement: A company is never appended to a name that already names it
The company step of the per-company split (requirement "An item that names no company is split per company when files are tied to it") SHALL treat an item's name as naming a company when the institutions table recognises that company anywhere in the name, also when the name names a second table company as well (for example inside an employer text such as "בזק בינלאומי בע"מ" or "בנק לאומי בע"מ"). When the company printed on a tied file is one of the companies the item's name already names, the file SHALL stay on the item, the item SHALL NOT be renamed by the company step, and no sibling SHALL be created for that company. The same rule SHALL apply to the label of a child file matched to a list item. Tying the same file, or another file of the same company, to the item again SHALL therefore leave its name unchanged. The employer step is not changed by this requirement.

Existing names that already carry a repeated ending SHALL be cleaned once: where the last " — " part of a list item's name or of a file's label repeats the part before it exactly, the repeats SHALL be removed so the part appears once. No other part of a name SHALL change.

#### Scenario: Employer text reads as a second company
- **WHEN** the planner ties a Harel provident fund file to the item "אישור יתרת קופת גמל הראל (חשבון …4747) ליום 31.12.2025 — בזק בינלאומי בע"מ"
- **THEN** the file is attached to the item and the item keeps its name

#### Scenario: Same file tied three times
- **WHEN** the planner ties the same Harel file to that item in three planner runs
- **THEN** the item's name is the same after each run

#### Scenario: Item that names no company at all
- **WHEN** the planner ties one Harel file with no printed employer to the item "קרן השתלמות ניב"
- **THEN** the item is renamed "קרן השתלמות ניב — הראל", as before

#### Scenario: Child label of a matched file
- **WHEN** a child file from Harel matches the item "קופת גמל הראל — בנק לאומי בע"מ"
- **THEN** the child's label is the item's name with no company added

#### Scenario: Existing repeated name
- **WHEN** a list item is named "אישור יתרת קופת גמל הראל (חשבון …4747) ליום 31.12.2025 — בזק בינלאומי בע"מ — הראל — הראל — הראל" when the cleanup runs
- **THEN** its name becomes "אישור יתרת קופת גמל הראל (חשבון …4747) ליום 31.12.2025 — בזק בינלאומי בע"מ — הראל"

#### Scenario: Name with no repeat
- **WHEN** a list item is named "קרן השתלמות ניב — מיטב — פרייסמנס בע"מ" when the cleanup runs
- **THEN** its name does not change
