# Topic 5: Functional Requirements
Functional requirements specify system actions. Student functions: menu view/search, item selection, cart review, order submission, reference and status. Staff: receive/view orders, manage preparation, update status, mark handover. Admin: maintain menu; user administration only if approved.

| ID | Requirement | Actor | Priority |
|---|---|---|---|
| FR-01 | Display available menu items | Student | High |
| FR-02 | Select available items and quantities | Student | High |
| FR-03 | Review items/quantities before submission | Student | High |
| FR-04 | Record submitted order | Student | High |
| FR-05 | Provide reference after success | Student | High |
| FR-06 | Staff view orders needing action | Staff | High |
| FR-07 | Staff view reference, items, quantities | Staff | High |
| FR-08 | Authorized staff update approved status | Staff | High |
| FR-09 | Student view own current status | Student | Medium |
| FR-10 | Student view own order details | Student | Medium |
| FR-11 | Staff mark collected/completed | Staff | High |
| FR-12 | Admin add menu item | Admin | High if system-managed |
| FR-13 | Admin update item | Admin | High if system-managed |
| FR-14 | Admin set availability | Admin | High if system-managed |
| FR-15 | Admin remove/deactivate item | Admin | Medium |
| FR-16 | Admin manage users, if approved | Admin | Low/conditional |
| FR-17 | Approved access method and role restrictions | All roles | High; design pending |
| FR-18 | Search available items using approved criteria | Student | Medium |
| FR-19 | Staff manage preparation under approved workflow | Staff | High |

Proposed flow: maintain menu; student browses/selects/reviews/submits; system records and provides reference; staff prepare/update; student checks status; staff record handover. Status labels require confirmation. No payment or delivery assumed.

**KAN-15:** Document role functions, menu/order management, tracking, workflow, and use cases; use unique, clear, testable IDs and mark optional scope.  
**Deliverables:** FR table, modules, workflow/use cases, priority notes.  
**Completion comment:** Completed proposed FRs with IDs, roles, order/menu handling, tracking, and workflow; no implementation is claimed.
