
# Smart Canteen Management System
## API Design

### 1. Introduction
API (Application Programming Interface) allows the frontend and backend of the Smart Canteen Management System to communicate with each other.

### 2. API Endpoints

#### 1. Student API
- POST /api/students/register
  - Registers a new student.
- GET /api/students
  - Displays student details.
- GET /api/students/{id}
  - Retrieves a particular student.

#### 2. Food Item API
- GET /api/food
  - Displays all available food items.
- GET /api/food/{id}
  - Displays details of a particular food item.

#### 3. Order API
- POST /api/orders
  - Places a new food order.
- GET /api/orders/{id}
  - Retrieves order details.
- PUT /api/orders/{id}/status
  - Updates order status.

#### 4. Payment API
- POST /api/payments
  - Processes payment details.
- GET /api/payments/{id}
  - Retrieves payment information.

#### 5. Pickup API
- POST /api/pickup
  - Generates pickup details.
- GET /api/pickup/{id}
  - Retrieves pickup status.

### 3. HTTP Methods
- GET – Retrieve information.
- POST – Create new information.
- PUT – Update existing information.
- DELETE – Delete information.

### 4. Data Format
The API uses JSON format to exchange information between frontend and backend.

Example:
{
  "student_id": 101,
  "food_id": 201,
  "quantity": 2
}

### 5. Security
- Validate student information.
- Protect user data.
- Verify payment status.
- Restrict unauthorized access.

### 6. Conclusion
The API design defines communication between different modules of the Smart Canteen Management System and helps manage students, food items, orders, payments and pickups.
