# Smart Canteen Management System

## System architecture

### Components

**React frontend**: student registration/login, food browsing, cart and scheduled checkout, payment record, order history/tracking, queue view, and admin dashboard. UI requests pass through `frontend/src/services/canteenApi.js`, which selects demo storage or the HTTP API.

**Node.js API**: Express routes validate input, authenticate signed bearer tokens, enforce student ownership/admin roles, calculate order totals from database prices, manage queue sequence and coordinate transactions.

**MySQL database**: normalized student/admin accounts, categories and food, persistent student carts, orders and item snapshots, payment/pickup records, queue entries/sequences, and status history. See `Database_Schema.md` and `SQL_Implementation.sql`.

### Request path

```text
Student/Admin → React + Router → service layer → Express API → parameterized MySQL queries
                                      ↘ browser mock store (demo mode)
```

The UI can run without the API in demo mode. Backend mode uses JWTs; student records are scoped to the token subject, and admin endpoints require an admin-role token. Passwords are bcrypt-hashed on the server. Database credentials and JWT secret come from the backend environment file.

### Checkout and queue workflow

1. A signed-in student sends item IDs, quantities and pickup schedule.
2. The API locks selected menu rows, checks availability and quantity limits, and calculates prices on the server.
3. A database transaction inserts the order, order items and initial status history; it commits before the order is returned.
4. Payment uses Razorpay Test Mode when configured; the API creates the provider order and verifies the signature plus server-fetched captured status before recording success. Without credentials, explicit demo actions record only `Simulated`; Cash on Pickup creates no online charge.
5. When an administrator advances an eligible paid or cash-on-pickup order to Confirmed, a transaction updates status/history and allocates a unique pickup-date queue number.
6. Order, pickup, and queue status remain synchronized as the authorized administrator advances valid stages.

Order lifecycle and verified payment events create deduplicated, database-backed notifications in the same transaction as the event. The student dashboard bell refreshes unread count and the latest notices every 20 seconds while visible; selecting an order notice opens its order tracking page. The admin dashboard includes a recent notification activity view. No websocket/email/push provider is configured. Demo-mode notices are stored in browser demo data and simulated payment notices explicitly do not represent money movement.
