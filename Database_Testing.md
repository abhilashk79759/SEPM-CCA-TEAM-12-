# Database and API Verification Plan

Target database: MySQL 8.0.16 or newer with InnoDB. Load the clean-install schema from `SQL_Implementation.sql`, configure `backend/.env`, then run `npm run db:check` in `backend` before starting the API.

## Schema checks

```sql
USE smart_canteen;
SHOW TABLES;
SHOW CREATE TABLE students;
SHOW CREATE TABLE food_items;
SHOW CREATE TABLE student_carts;
SHOW CREATE TABLE cart_items;
SHOW CREATE TABLE orders;
SHOW CREATE TABLE order_items;
SHOW CREATE TABLE payments;
SHOW CREATE TABLE payment_attempts;
SHOW CREATE TABLE payment_webhook_events;
SHOW CREATE TABLE pickups;
SHOW CREATE TABLE queue_entries;
SHOW CREATE TABLE order_status_history;
```

Confirm email, order-code, payment/order, pickup/order, queue/order, and queue-date/number unique keys. Check that FK constraints and non-negative price/amount and quantity checks are present. Do not select or publish password-hash values during routine testing.

## API checks

1. Register a student; verify the response omits password/hash and returns a student token.
2. Log in with valid and invalid credentials; confirm invalid credentials do not produce a token.
3. Request `/api/students/me` and confirm the token identifies the returned student.
3a. Change the password with the correct current password, then confirm old credentials fail and the new password works.
3b. Add/update/remove/clear cart items; verify unavailable menu entries are rejected and returned totals use current database prices.
4. Request another student's order, payment, or pickup; expect `403`.
5. Attempt order submission with invalid food IDs, unavailable food, quantity 0/11, stale pickup time, mismatched slot, and a tampered amount; confirm requests are rejected or amount is recalculated from locked menu rows.
6. Create an order; confirm the order and all order-item rows either commit together or roll back together.
7. Repeat admin status transitions out of order; expect `409`. Advance Pending → Confirmed and verify the status history, pickup state, and exactly one queue entry/number.
7a. Look up the queue entry by order; confirm owner/admin access and that pending orders have no active queue entry.
7b. Cancel a pending order; verify later-stage orders reject cancellation and payment/pickup records are synchronized.
8. Confirm same-date queue numbers remain unique under concurrent confirmations and queue positions update after completion.
9. Verify the payment behavior by method: demo remains visibly Simulated, Cash on Pickup has no online charge, and Razorpay is marked Successful only after signature, captured status, order, amount, and currency are confirmed. No card fields should be accepted or stored.
9a. With Razorpay Test Mode keys, exercise captured, failed, dismissed and retried checkouts. Confirm signatures, provider-reported captured status, currency and amount are checked.
9b. Deliver the same signed webhook twice and deliver failed/captured events out of order; verify event IDs and conditional status transitions prevent duplicate or regressive updates.
10. Check `/api/admin/stats` counts against SQL aggregates and verify admin-only endpoints reject student tokens.
11. Verify protected endpoints reject missing or invalid tokens with `401`; wrong-role requests receive `403`.

## Local verification in this checkout

The backend JavaScript syntax check and frontend production build are run during implementation. A MySQL server and database credentials are not part of the repository, so constraint, transaction, and end-to-end API checks require a locally configured MySQL instance; no successful database connection is claimed until `npm run db:check` passes.
