# Smart Canteen Management System

## System Architecture

### 1. Introduction
The system architecture describes the overall structure of the Smart Canteen Management System. It explains how the frontend, backend, database and users interact with each other.

### 2. Architecture Components

**1. User Interface (Frontend)**
- Student registration and login
- Display food menu
- Place food orders
- View order status
- Make payments

**2. Backend**
- Handles user requests
- Processes food orders
- Calculates total amount
- Manages payment details
- Updates pickup status

**3. Database**
- Stores student information
- Stores food item details
- Stores order information
- Stores payment records
- Stores pickup details

### 3. System Workflow
1. Student logs into the system.
2. Student views the available food items.
3. Student selects food items and quantity.
4. The system calculates the total amount.
5. Student confirms the order.
6. Payment details are stored.
7. The canteen processes the order.
8. Student collects the order using pickup details.

### 4. Architecture Flow

Student → Frontend → Backend → Database

Database → Backend → Frontend → Student

### 5. Conclusion
The proposed architecture provides an organized structure for managing student orders, food items, payments and pickup details efficiently.
