# Topic 8: Use Case Diagram
UML use case model: actors Student, Canteen Staff, Administrator; system boundary is the Smart Canteen system. Students: register/login, view/search menu, cart, place order, view status. Staff: receive orders, manage preparation, update status. Admin: manage menu, add/update/remove items, manage users if approved. Associations connect roles to functions. No include/extend links are asserted because mandatory or conditional behavior was not established. Payment actor excluded.

| ID | Use case | Actor | Description |
|---|---|---|---|
| UC-01 | Register and Login | Student | Approved access method |
| UC-02 | View Food Menu | Student | View items |
| UC-03 | Search Food Items | Student | Find items |
| UC-04 | Add Items to Cart | Student | Select quantities |
| UC-05 | Place Food Order | Student | Submit order |
| UC-06 | View Order Status | Student | View progress |
| UC-07 | Receive Orders | Staff | View submitted orders |
| UC-08 | Manage Food Preparation | Staff | Handle preparation |
| UC-09 | Update Order Status | Staff | Record progress |
| UC-10 | Manage Food Menu | Admin | Maintain menu |
| UC-11 | Add Food Items | Admin | Add item |
| UC-12 | Update Food Items | Admin | Change item |
| UC-13 | Remove Food Items | Admin | Remove/deactivate |
| UC-14 | Manage Users | Admin | If approved |

### PlantUML source
    @startuml
    left to right direction
    actor Student
    actor "Canteen Staff" as Staff
    actor Administrator as Admin
    rectangle "Smart Canteen Pre-Ordering and Queue Management System" {
      usecase "Register and Login" as UC1
      usecase "View Food Menu" as UC2
      usecase "Search Food Items" as UC3
      usecase "Add Items to Cart" as UC4
      usecase "Place Food Order" as UC5
      usecase "View Order Status" as UC6
      usecase "Receive Orders" as UC7
      usecase "Manage Food Preparation" as UC8
      usecase "Update Order Status" as UC9
      usecase "Manage Food Menu" as UC10
      usecase "Add Food Items" as UC11
      usecase "Update Food Items" as UC12
      usecase "Remove Food Items" as UC13
      usecase "Manage Users" as UC14
    }
    Student -- UC1
    Student -- UC2
    Student -- UC3
    Student -- UC4
    Student -- UC5
    Student -- UC6
    Staff -- UC7
    Staff -- UC8
    Staff -- UC9
    Admin -- UC10
    Admin -- UC11
    Admin -- UC12
    Admin -- UC13
    Admin -- UC14
    @enduml

**KAN-18:** Create UML use-case documentation, actors, boundary, tables, explanation, PlantUML; justify include/extend.  
**Deliverables:** Diagram/source, actor/use-case/association tables.  
**Completion comment:** Completed proposed use-case model with three actors and boundary. Include/extend omitted without workflow justification.
