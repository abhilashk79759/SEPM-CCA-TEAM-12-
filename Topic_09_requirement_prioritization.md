# Topic 9: Requirement Prioritization
Prioritization ranks requirements by value, urgency, risk, dependency, and effort. Techniques: MoSCoW (Must/Should/Could/Won't this time); numerical ranking (only use actual participant rankings); priority matrix; value-versus-effort. Priorities below are proposals, not approvals.

| Requirement | MoSCoW | Reason |
|---|---|---|
| FR-17 approved access | Must, design pending | Identify orders/restrict roles |
| FR-01 menu | Must | Needed to select |
| FR-02/03 cart/review | Must | Forms/checks order |
| FR-04 order | Must | Core purpose |
| FR-06/07 staff receipt/details | Must | Preparation |
| FR-08/11 status/completion | Must | Handling/handover |
| FR-09/10 student tracking | Should | Collection clarity; confirm |
| FR-12–15 menu maintenance | Must if system-managed | Keep menu current |
| FR-16 user admin | Could/scope decision | May be handled elsewhere |
| FR-18 search | Could | Convenience |
| Queue estimates | Won't this time unless approved | Not baseline |

High priorities support core ordering, staff handling, role security, and order integrity. Medium items improve usability/status; low items depend on scope.

| ID | Requirement | Priority | Reason |
|---|---|---|---|
| FR-01 to FR-08 | Menu, selection, review, order, staff viewing | High | Core workflow |
| FR-09/10 | Student status/details | Medium | Useful tracking |
| FR-11 | Mark collected | High | Completes handover |
| FR-12–14 | Menu add/update/availability | High if system-maintained | Current menu |
| FR-15 | Remove/deactivate | Medium | Maintenance |
| FR-16 | User administration | Low/conditional | Scope uncertain |
| FR-17 | Access | High | Roles/identity |
| FR-18 | Search | Medium | Menu-dependent |
| FR-19 | Preparation | High | Staff operation |

| NFR | Priority | Reason |
|---|---|---|
| NFR-01/02 | High | Core interaction; targets pending |
| NFR-03 | Medium | Status tracking |
| NFR-04/05 | High | Integrity and failure clarity |
| NFR-06 | High | Canteen availability; target pending |
| NFR-07/08 | High | Protect staff/admin actions |
| NFR-09 | High | Privacy |
| NFR-10 | Medium | Usability |
| NFR-11 | High | Feedback |
| NFR-12 | High | Access; matrix pending |
| NFR-13 | Medium | Maintenance |
| NFR-14 | Medium | Workload pending |

| Requirement | Value | Effort | Suggested priority |
|---|---|---|---|
| Menu view | High | Low-medium | High |
| Cart/review | High | Medium | High |
| Order submission | Very high | Medium-high | High |
| Staff order view | Very high | Medium | High |
| Staff status | High | Medium | High |
| Student tracking | Medium-high | Medium | Medium |
| Menu maintenance | High ongoing | Medium | High if approved |
| User admin | Medium | Medium-high | Low pending scope |
| Search | Medium | Low-medium | Menu-dependent |
| Role access | High | Medium/design-dependent | High |

Conflicts, dependencies, uncertain effort, scope change, and treating proposals as approval are common challenges. Record rationale and review.

**KAN-19:** Prioritize FR/NFR using MoSCoW, relative levels, value-effort, rationale, dependencies, and pending stakeholder review.  
**Deliverables:** MoSCoW, functional/NFR priority tables, value-effort, dependencies.  
**Completion comment:** Completed proposed prioritization and qualitative value-effort analysis. Priorities await stakeholder review.
