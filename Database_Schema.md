# Smart Canteen Database Design

The implementation targets **MySQL 8.0.16 or newer** with InnoDB and `utf8mb4`. The executable schema is [SQL_Implementation.sql](SQL_Implementation.sql). It is repeatable for a clean initial setup: database/tables use `IF NOT EXISTS`, and the five menu seed rows are inserted only when missing. It is not a migration for an older database or the previous legacy schema. Back up existing data and write/review a versioned migration before applying this schema to a database that already contains tables; `IF NOT EXISTS` does not alter or upgrade those tables.

## Tables and relationships

| Table | Purpose and key constraints |
| --- | --- |
| `students` | Student identity and bcrypt password hash; unique email; no plain-text password. |
| `admins` | Provisioned administrator identity and bcrypt password hash; unique email; no public registration. |
| `food_categories` | Unique category names and optional descriptions. |
| `food_items` | Menu, category FK, non-negative decimal price, image reference, availability. Category deletion is restricted while items reference it. |
| `student_carts` | One persistent cart per student; deleting a student deletes their cart. |
| `cart_items` | Cart/food FKs and quantity check (1–10); prices are read live from menu rows and recalculated by the API. |
| `orders` | Student FK, server-calculated total, order/payment status, scheduled pickup datetime and slot. Each order has a public `order_code` such as `SC-1001`. |
| `order_items` | Order and food FKs, quantity check (1–10), unit price and subtotal snapshots, and food-name snapshot for historical receipts. A food can occur in many orders; one order stores each food at most once. |
| `payments` | One-to-one with an order and student; method, amount/currency, payment status, gateway order/payment ids and transaction reference. No card number, CVV, UPI PIN, or banking passwords. |
| `payment_attempts` | Retry history for a payment; unique attempt number and provider order/payment ids allow controlled retries. |
| `payment_webhook_events` | Unique provider event IDs deduplicate webhook deliveries transactionally. |
| `pickups` | One-to-one pickup time, status, token and counter. Kept because the existing frontend tracking flow uses pickup details. |
| `queue_entries` | One queue entry per order; queue number is unique per pickup date; queue status follows the order. |
| `queue_sequences` | Per-pickup-date counter locked inside the order-status transaction to prevent duplicate queue numbers under concurrent confirmations. |
| `order_status_history` | Timestamped status changes and optional administrator FK. History is written in the same transaction as status changes. |
| `notifications` | Student-owned order event notices; optional order FK, read flag, event type and unique nullable event key for idempotent delivery. |

`students 1:0..1 student_carts`; `student_carts 1:N cart_items`; `students 1:N orders`; `orders 1:N order_items`; `food_items 1:N order_items`; `food_categories 1:N food_items`; `orders 1:0..1 payments`; `payments 1:N payment_attempts`; `payments 1:N payment_webhook_events`; `orders 1:0..1 pickups`; `orders 1:0..1 queue_entries`; and `students 1:N notifications` (each notification may refer to an order).

Deleting a food item with historical order references marks it unavailable instead of breaking receipt history. Removing a category or food item with a live FK reference is otherwise restricted. Monetary values use `DECIMAL(10,2)` and server-side checkout recalculates all line totals from locked menu rows.

## Integrity and security

- Unique constraints protect student/admin email, order code, payment-per-order, queue-per-order, and queue number per pickup date.
- Foreign keys use `RESTRICT`, `CASCADE`, or `SET NULL` according to history ownership.
- Price, quantity, subtotal, and total checks are defined in SQL as well as validated in the API.
- Checkout inserts an order and every order item in one transaction. Order IDs are not returned as successful until that transaction commits.
- Queue numbering locks the corresponding date row before incrementing the counter.
- Checkout uses a unique idempotency key; provider attempts and webhook event IDs are deduplicated and payment state changes are conditional/transactional.
- Password hashes are generated server-side with bcrypt. DB credentials and JWT signing key are read from `backend/.env`; they are not committed.
- Students may access only their own profiles, orders, payments, pickups, and queue records. Administrator APIs require a signed JWT with the admin role.

The frontend mock mode remains available without MySQL. The mock store is a demo only; backend mode uses the Node API and MySQL schema.
