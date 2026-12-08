# Smart Canteen Pre-Ordering and Queue Management System

## Component Design Documentation

### 1. Introduction

This document describes the major components of the Smart Canteen
Pre-Ordering and Queue Management System and their responsibilities. The
design is organized around the student ordering process and the canteen
administration activities.

### 2. Components of the System

#### 2.1 Student Component

**Purpose:** Provides the student-facing entry point to the system.

**Responsibilities:** - Allows students to access the system through the
student login interface. - Initiates the student ordering journey.

**Related UI:** `UI_01_Student_Login.png`

#### 2.2 Food Menu Component

**Purpose:** Presents the food items available in the canteen.

**Responsibilities:** - Displays the available food menu to students. -
Supplies the menu information needed when students choose food items.

**Related UI:** `UI_02_Food_Menu.png`

#### 2.3 Cart and Order Component

**Purpose:** Supports preparation and placement of a food order.

**Responsibilities:** - Holds the food items selected by the student for
review. - Allows the student to review the cart before proceeding with
the order. - Initiates the order process.

**Related UI:** `UI_03_Cart_Order.png`

#### 2.4 Payment Component

**Purpose:** Represents the payment stage of the ordering process.

**Responsibilities:** - Provides the payment interface for an order. -
Represents the stage in which the student proceeds with payment.

**Related UI:** `UI_04_Payment.png`

#### 2.5 Pickup Component

**Purpose:** Supports the pickup stage after an order has been placed.

**Responsibilities:** - Represents pickup-related information for an
order. - Supports the pickup process associated with the order.

#### 2.6 Order Tracking Component

**Purpose:** Allows students to check the progress of their orders.

**Responsibilities:** - Displays order progress or status to the
student. - Helps the student follow the order after placement.

**Related UI:** `UI_05_Order_Tracking.png`

#### 2.7 Canteen Admin Component

**Purpose:** Represents the administrative side of the system.

**Responsibilities:** - Supports canteen administration activities. -
Handles the administrative functions represented in the system design,
such as managing food and order information.

### 3. Component Interaction

The components work together in the following high-level sequence:

1.  The Student component provides access to the system.
2.  The Food Menu component presents the available food items.
3.  The Cart and Order component supports reviewing selected items and
    placing an order.
4.  The Payment component represents the payment stage.
5.  The Pickup component supports the pickup stage.
6.  The Order Tracking component provides order progress information to
    the student.
7.  The Canteen Admin component supports administrative activities
    related to food and orders.

### 4. High-Level Component Flow

**Student → Food Menu → Cart and Order → Payment → Pickup → Order
Tracking**

The Canteen Admin component supports the administrative activities
associated with the system.

### 5. Design Considerations

-   Each component has a separate responsibility.
-   The student-facing components follow the order journey from login to
    order tracking.
-   Administrative activities are represented separately through the
    Canteen Admin component.
-   The component design is intended to make the system easier to
    understand, maintain, and extend.

### 6. Conclusion

The component design divides the Smart Canteen Pre-Ordering and Queue
Management System into clear functional parts. These components
represent student access, food menu viewing, cart and order placement,
payment, pickup, order tracking, and canteen administration.
