
# Smart Canteen Management System
## Database Schema

### 1. Introduction
The database schema describes the structure of the Smart Canteen Management System. It stores student details, food items, orders, payments and pickup information.

### 2. Database Tables

#### 1. STUDENT
- student_id (Primary Key)
- student_name
- email
- phone

#### 2. FOOD_ITEM
- food_id (Primary Key)
- food_name
- price
- category

#### 3. ORDERS
- order_id (Primary Key)
- student_id (Foreign Key)
- order_date
- total_amount
- order_status

#### 4. ORDER_ITEM
- order_item_id (Primary Key)
- order_id (Foreign Key)
- food_id (Foreign Key)
- quantity
- subtotal

#### 5. PAYMENT
- payment_id (Primary Key)
- order_id (Foreign Key)
- payment_date
- amount
- payment_method
- payment_status

#### 6. PICKUP
- pick_id (Primary Key)
- order_id (Foreign Key)
- pickup_time
- pickup_status
- pickup_token

### 3. Relationships

1. STUDENT to ORDERS: One student can place many orders (1:N).
2. ORDERS to ORDER_ITEM: One order can contain many order items (1:N).
3. FOOD_ITEM to ORDER_ITEM: One food item can appear in many order items (1:N).
4. ORDERS to PAYMENT: One order has one payment (1:1).
5. ORDERS to PICKUP: One order has one pickup record (1:1).

### 4. Primary Keys
Primary keys uniquely identify each record in a database table.

### 5. Foreign Keys
Foreign keys connect related tables and maintain relationships between them.

### 6. Conclusion
The database schema provides an organized structure for managing student information, food items, orders, payments and pickup details in the Smart Canteen Management System.
