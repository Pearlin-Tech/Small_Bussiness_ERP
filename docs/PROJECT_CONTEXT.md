# Project context

## Sources
- Small_Business_ERP_Technical_Scope.docx is the functional scope.
- Small_Business_ERP_Milestone_Plan_Updated.docx provides proposed defaults, sequencing and acceptance examples.
- User requests a frontend-first approach and a maximum ten-day target. The milestone estimates are not commitments for this accelerated schedule.

## Decisions and assumptions
Use one business and one stock location. Proposed defaults include INR, Asia/Kolkata, 15-day payment terms, tax-exclusive prices and a stock threshold of 5. Confirm business-specific tax and rounding rules before posting real transactions. Use Administrator and Staff as the documented roles; owner maps to Administrator unless the user specifies otherwise.

## Sequence
Public home → sign in → management workspace. Build the home first. Later work should preserve shared visual tokens and reusable components. The technical scope excludes payroll, manufacturing, multi-warehouse, statutory filing, payment gateways and native apps.

## Open decisions
Final brand name, exact staff permissions, hosting, tax examples and the reduced scope for the ten-day delivery remain to be confirmed.
