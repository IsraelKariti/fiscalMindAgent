# admin-viewer-access Specification

## Purpose
What stays with full admins when other people hold limited admin access: the alert emails for admins and the rule about the last full admin. The single read-only admin level this capability first defined is replaced by the separate permissions of `admin-permissions`.

## Requirements

### Requirement: Alerts and admin-only duties stay with full admins
Alert emails for admins SHALL go to full admins only. A limited admin SHALL NOT count as an admin for the rule that the last admin cannot be removed, whatever permissions he holds.

#### Scenario: An alert is raised
- **WHEN** the platform raises an alert for admins and there is one full admin and one limited admin
- **THEN** only the full admin receives the email

#### Scenario: The last full admin
- **WHEN** there is one full admin and two limited admins, and someone tries to lower the full admin
- **THEN** the change is refused because he is the last full admin
