## ADDED Requirements

### Requirement: A questionnaire item of the spouse names the spouse in its title
When the questionnaire step creates a list item for an asset or a liability that the client's answer gives to the spouse, the item's title SHALL say that it belongs to the spouse. The title SHALL use the spouse's first name when the answer gives it, and the words "של בן/בת הזוג" (in the fitting gender) when it does not. The title SHALL still name the company and the kind of document, as for an item of the client. An asset of the client and the same kind of asset of the spouse SHALL be two separate items.

#### Scenario: The answer lists funds of the client and funds of the spouse
- **WHEN** the client answers the pension and funds question with "יש ברשותי קרן פנסיה של הפניקס, קרן השתלמות לעצמאיין של הראל, של שי בן זוגי- פנסיה אלטשולר, קרן השתלמות - הראל"
- **THEN** four items are created: the client's Phoenix pension, the client's Harel study fund, a pension item whose title names Altshuler Shaham and Shai, and a study fund item whose title names Harel and Shai

#### Scenario: The answer gives the spouse no name
- **WHEN** the client answers "לבעלי יש פנסיה במנורה"
- **THEN** the pension item's title names Menora and says that it belongs to the spouse

#### Scenario: An item of the client stays unchanged
- **WHEN** the client answers "יש לי פנסיה במגדל" and mentions no spouse
- **THEN** the pension item's title names Migdal and names no spouse
