# Smart Canteen HTTP API

The backend is Node.js 20+, Express, MySQL 8 and JSON. Protected routes require `Authorization: Bearer <JWT>`. Access tokens include `sub` and a server-verified `role` claim. Student endpoints enforce record ownership; admin endpoints require the `admin` role.

## Authentication and student profiles

| Method | Route | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/api/students/register` | Public | Validate student data, bcrypt the password, create account and return a session token. |
| POST | `/api/auth/student/login` | Public | Verify student credentials and issue a student token. |
| POST | `/api/auth/admin/login` | Public | Verify a provisioned admin and issue an admin token. |
| POST | `/api/students/me/password` | Student | Verify current password and securely replace its hash. |
| GET | `/api/students/me` | Student | Current student's public profile. |
| PUT | `/api/students/me` | Student | Update name and phone. |
| GET | `/api/students` | Admin | Student directory without password hashes. |
| GET | `/api/students/{id}` | Self or admin | One public student record. |

There is no admin registration endpoint. Provision an administrator using `INITIAL_ADMIN_*` environment variables on backend startup.

Logout uses bearer JWTs without server sessions: the frontend clears its stored token. A token remains valid until expiry if copied elsewhere; password changes do not revoke existing tokens, so deploy short token lifetimes and a revocation/session store if immediate revocation is required.

## Student cart

| Method | Route | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/api/cart` | Student | Return the signed-in student's cart and server-priced total. |
| POST | `/api/cart/items` | Student | Add quantity of an available food item (body: `{ "food_id": 1, "quantity": 2 }`). |
| PUT | `/api/cart/items/{foodId}` | Student | Set quantity (body: `{ "quantity": 3 }`). |
| DELETE | `/api/cart/items/{foodId}` | Student | Remove one cart line. |
| DELETE | `/api/cart` | Student | Clear the cart. |

Cart entries are stored in MySQL when backend mode is enabled. Cart totals use current menu prices; checkout recalculates the order again from locked menu rows.

## Menu

| Method | Route | Access |
| --- | --- | --- |
| GET | `/api/food/categories` | Public |
| POST, PUT, DELETE | `/api/food/categories[/{id}]` | Admin |
| GET | `/api/food` and `/api/food/{id}` | Public |
| POST, PUT, DELETE | `/api/food[/{id}]` | Admin |

Menu list supports `search`, `category`, `available=true|false`, and `sort=price-asc|price-desc`. Categories can be entered by food name in the editor; unknown category names are created during the admin food operation.

## Orders and queue

| Method | Route | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/api/orders` | Student | Create order and order items in one transaction; server loads current prices and calculates totals. |
| GET | `/api/orders` | Student | Current student's order history. |
| GET | `/api/orders/{id}` | Owner or admin | Order, item snapshots, payment, pickup and status history. |
| DELETE | `/api/orders/{id}` | Student owner | Cancel a Pending order only; later statuses return `409`. |
| PUT | `/api/orders/{id}/status` | Admin | Apply the next valid status transition and synchronize history, pickup and queue. |
| GET | `/api/queue/me` | Student | Own active queue entries and positions. |
| GET | `/api/queue/order/{orderId}` | Owner or admin | Queue entry/position for one order, or `entry: null` before queueing. |
| GET | `/api/admin/queue` | Admin | All active queue entries and positions. |

Statuses advance `Pending → Confirmed → Accepted → Preparing → Ready for Pickup → Completed`. A student can cancel only a Pending order. Queue numbers are allocated transactionally when an admin confirms an order with a scheduled pickup. No cancellation after confirmation, refunds, or other cancellation policy is defined.

## Payments and pickup

| Method | Route | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/api/payments/create-order` | Student | Idempotently create the canteen order/payment; creates a Razorpay order in configured mode or returns an explicit demo/cash flow. Requires `Idempotency-Key` header. |
| POST | `/api/payments/verify` | Student/payment owner | Verify Razorpay checkout signature and provider captured status, or record a clearly simulated demo result. |
| POST | `/api/payments/webhook` | Razorpay | Verify HMAC signature on raw body and idempotently apply `payment.captured` / `payment.failed` events. |
| GET | `/api/payments/{paymentId}` | Owner or admin | Retrieve payment status and non-sensitive references. |
| GET | `/api/orders/{orderId}/payment` | Owner or admin | Retrieve payment associated with one order. |
| POST | `/api/payments/{paymentId}/retry` | Student/payment owner | Create a new attempt only after a failed online attempt for a pending order; limited to five attempts. |
| GET | `/api/payments` | Student | Own payment history. |
| POST | `/api/pickup` | Student/order owner | Create or update pickup details for the order. |
| GET | `/api/pickup/{id}` | Owner or admin | One pickup record. |
| GET | `/api/notifications?limit=50` | Student | Own latest notices (up to 100), with unread count. |
| GET | `/api/notifications/unread-count` | Student | Own unread count. |
| PATCH | `/api/notifications/{id}/read` | Student | Mark one owned notice read. |
| PATCH | `/api/notifications/read-all` | Student | Mark all owned notices read. |
| DELETE | `/api/notifications/{id}` | Student | Delete one owned notice. |

`PAYMENT_MODE=demo` is the default when no gateway is configured. Demo success becomes `Simulated`, never `Successful`, and does not represent money transferred. `PAYMENT_MODE=razorpay` requires server-side `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`; use `rzp_test_` credentials outside production. Razorpay responses are signature-checked and fetched server-to-server; only a provider-reported `captured` payment becomes `Successful`. The webhook secret is separate. Cash on Pickup creates a `Cash on Pickup` record without an online charge. No card number, CVV, UPI PIN, or banking password is accepted or stored. Retry history and webhook event IDs are persisted. A verified payment does not automatically skip the existing admin order confirmation workflow.

### Payment request examples

`POST /api/payments/create-order` requires a student JWT and a unique-per-checkout key, for example `Idempotency-Key: 98f0f4c4-1b4e-4bdf-9f33-6a1a94854aa1`. JSON body: `{ "items":[{"food_id":1,"quantity":2}], "pickup_time":"<future ISO datetime>", "pickup_slot":"12:00 PM", "payment_method":"UPI" }`. The server derives item prices and total from MySQL. In Razorpay mode the response includes the public `key_id`, provider `gateway_order`, canteen `order`, and payment record. In demo mode it includes `mode: "demo"` and no provider order. Cash returns `mode: "cash"`.

For Razorpay success, the browser posts `{ "payment_id": 5, "razorpay_order_id":"order_…", "razorpay_payment_id":"pay_…", "razorpay_signature":"…" }` to `/api/payments/verify`. The API compares the signature against the stored gateway order, then fetches the payment from Razorpay and validates captured status, order, amount, and currency before marking success. Demo verification accepts `{ "payment_id":5, "demo_result":"success" }` only outside production and records `Simulated`; `failure` records `Failed`.

Webhook: configure `POST https://<your-public-host>/api/payments/webhook` in Razorpay Test Mode with the `payment.captured` and `payment.failed` events and a separate webhook secret. The route checks `X-Razorpay-Signature` against the untouched raw request body and stores unique `x-razorpay-event-id` values. Duplicate deliveries are acknowledged without reapplying a state change. A local `localhost` URL is not reachable by Razorpay; use a secure public staging endpoint for webhook testing.

## Administrator operations

| Method | Route | Access |
| --- | --- | --- |
| GET | `/api/admin/me` | Admin |
| GET | `/api/admin/stats` | Admin; exact aggregate student/order/menu/queue counts and payment status totals |
| GET | `/api/admin/dashboard` | Admin; returns sanitized students, menu, orders, payments and active queue records for dashboard/report summaries |
| GET | `/api/admin/students` | Admin |
| GET | `/api/admin/orders?search=` | Admin |
| GET | `/api/admin/payments` | Admin |
| GET | `/api/admin/notifications` | Admin; latest 100 event notices, no student contact details |
| POST | `/api/notifications` | Admin; create a student notice with `{ "student_id":1, "order_id":2, "title":"Update", "message":"..." }` |
| GET | `/api/health` | Public; liveness only |

All SQL values use prepared statements. The backend does not accept client order totals, payment status, or admin role claims without a valid server-signed token.

## Request/response examples and errors

Registration request: `POST /api/students/register` with `{ "student_name":"Asha Rao", "email":"asha@example.edu", "phone":"9876543210", "password":"example-password" }`. A successful response is `{ "student": { "student_id": 12, "student_name":"Asha Rao", "email":"asha@example.edu", "phone":"9876543210" }, "token":"<signed JWT>" }`; password/hash fields are never returned.

Checkout request: `POST /api/payments/create-order` with the required idempotency header and `{ "items":[{"food_id":1,"quantity":2}], "pickup_time":"<future ISO datetime>", "pickup_slot":"12:00 PM", "payment_method":"UPI" }`. The response returns the server-priced canteen order and its payment flow. Client-sent prices and totals are ignored.

Errors use `{ "message":"Readable explanation." }`. Common responses: `400` invalid input/JSON, `401` missing/invalid/expired token or login credentials, `403` wrong role/record ownership, `404` unknown resource, `409` duplicate/conflict/invalid status transition, and `500` unexpected server failure (generic message in production).
