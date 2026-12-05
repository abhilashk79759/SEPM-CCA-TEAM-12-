# Topic 11: Software Requirements Specification (SRS)

## 1. Introduction
Purpose: document proposed behavior, quality, interfaces, environment, and acceptance methods. Scope: menu browsing/search, cart, pre-order/status, staff handling, approved admin functions. Payment, delivery, integrations excluded unless approved. Audience: team, users, staff/management, academic/college reviewers. Terms: FR functional, NFR non-functional, actor role, cart selected items, SRS specification, UML modeling language.

## 2. Overall description
Proposed canteen service; architecture/hosting/storage undecided. Users are students, staff, admins. Functions: access; menu/search; cart/order; reference/status; staff receipt/preparation/status; admin menu and conditional user management. Constraints: role restrictions, environment compatibility, canteen scope, no selected technology. Assumptions about management information, staff device, menu maintenance, access model, and network need confirmation.

## 3. System features
| Feature | Description | Requirements |
|---|---|---|
| Student access | Approved account/access approach | FR-17 |
| Menu/search | Display and search available items | FR-01, FR-18 |
| Cart | Select/review | FR-02/03 |
| Ordering | Record order/reference | FR-04/05 |
| Tracking | Show details/status | FR-09/10 |
| Staff handling | View orders/details | FR-06/07 |
| Preparation/status | Manage/update/complete | FR-08/11/19 |
| Menu admin | Add/update/availability/remove | FR-12–15 |
| User admin | If approved | FR-16 |

## 4. External interfaces
| Type | Proposed requirement |
|---|---|
| User | Student menu/search/cart/order/status; staff order/status; admin menu/user controls if approved |
| Hardware | Supported devices selected in design |
| Software | Browser/client, OS, runtime/storage selected in design |
| Communication | Approved network/security configuration defined in design |

## 5. Functional Requirements
FR-01 available menu; FR-02 select items/quantities; FR-03 review; FR-04 record order; FR-05 provide reference; FR-06 staff view orders; FR-07 staff view details; FR-08 staff update approved status; FR-09 student view status; FR-10 student view own details; FR-11 mark collected; FR-12 add menu item; FR-13 update item; FR-14 set availability; FR-15 remove/deactivate; FR-16 admin user management if approved; FR-17 access and role restrictions; FR-18 search; FR-19 staff preparation. Priorities follow Topic 5 and are proposals.

## 6. Non-Functional Requirements
NFR-01 menu response; NFR-02 order feedback; NFR-03 status response; NFR-04 confirm only recorded order; NFR-05 clear failure; NFR-06 approved availability schedule; NFR-07 staff access; NFR-08 admin access; NFR-09 necessary approved data; NFR-10 understandable labels; NFR-11 clear feedback; NFR-12 approved compatibility matrix; NFR-13 module documentation; NFR-14 approved workload. Thresholds require approval.

## 7. System and data requirements
Proposed hardware: supported student, staff, admin devices, network, hosting suitable to architecture. Software: selected browser/client, OS, runtime, storage if needed, access controls. No exact specs/vendors. Data: approved user info; menu item details/availability; cart selections; order reference/items/quantities; agreed status/current history. Retention/privacy to review; no payment data assumed.

## 8. Use case summary
Student: access, view/search menu, cart, order, status. Staff: receive, prepare, update. Admin: menu and users if approved.

## 9. Constraints and assumptions
Canteen scope; role access; selected environment; no payment/delivery. Confirm device/network, staff access, management information, menu process, and college data policies.

## 10. Traceability matrix
| Feature | FRs | NFRs |
|---|---|---|
| Access | FR-17 | NFR-07/09 |
| Menu | FR-01 | NFR-01/10/12 |
| Search | FR-18 | NFR-01/10 |
| Cart | FR-02/03 | NFR-10/11 |
| Ordering | FR-04/05 | NFR-02/04/05/11 |
| Tracking | FR-09/10 | NFR-03/09/10 |
| Staff order handling | FR-06/07 | NFR-07/10/12 |
| Preparation/status | FR-08/11/19 | NFR-03/04/07 |
| Menu admin | FR-12–15 | NFR-08/10 |
| User admin | FR-16 if approved | NFR-07/09 |

## 11. Acceptance criteria
- FR-01/14: available/unavailable item behavior follows approved rule.
- FR-02/03: displayed cart matches selections.
- FR-04/05 with NFR-02/04: success only if recorded, reference provided, approved limit met.
- FR-06/07: authorized staff see details; unauthorized denied.
- FR-08/11/19: approved statuses and completion recorded.
- FR-09/10: student sees correct permitted order/status.
- FR-12–15: menu updates reflected; unauthorized changes denied.
- FR-16/17 and NFR-07/08: approved roles enforced.
- FR-18: search follows agreed criteria.
- NFR-01–03: measured limits met in agreed environment.
- NFR-05/11: errors and confirmations accurately communicated.
- NFR-06: approved operating target met.
- NFR-09: only approved necessary data.
- NFR-10: agreed usability criteria met.
- NFR-12: main workflows pass on supported environment matrix.
- NFR-13: modules/responsibilities documented.
- NFR-14: approved workload meets approved criteria.

No testing is claimed complete; numeric limits must be set before testing.

**KAN-21:** Prepare structured SRS covering scope, users, features, interfaces, FR/NFR, system/data, use cases, assumptions, traceability, acceptance; preserve IDs and mark conditional targets.  
**Deliverables:** SRS sections/tables, traceability, acceptance criteria, open decisions.  
**Completion comment:** Completed proposed SRS including features, interfaces, requirements, data, use cases, constraints, traceability, and acceptance criteria. Conditional items/targets are labeled; no implementation, tests, or approval is claimed.
