CREATE DATABASE IF NOT EXISTS smart_canteen
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;
USE smart_canteen;

CREATE TABLE IF NOT EXISTS students (
  student_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  student_name VARCHAR(100) NOT NULL,
  email VARCHAR(254) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (student_id),
  CONSTRAINT uq_students_email UNIQUE (email)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS admins (
  admin_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  admin_name VARCHAR(100) NOT NULL,
  email VARCHAR(254) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (admin_id),
  CONSTRAINT uq_admins_email UNIQUE (email)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS food_categories (
  category_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  category_name VARCHAR(60) NOT NULL,
  description VARCHAR(255) NULL,
  PRIMARY KEY (category_id),
  CONSTRAINT uq_food_categories_name UNIQUE (category_name)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS food_items (
  food_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  category_id BIGINT UNSIGNED NOT NULL,
  food_name VARCHAR(100) NOT NULL,
  description VARCHAR(500) NOT NULL DEFAULT '',
  price DECIMAL(10,2) NOT NULL,
  image VARCHAR(500) NULL,
  availability BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (food_id),
  CONSTRAINT chk_food_price_nonnegative CHECK (price >= 0),
  CONSTRAINT fk_food_category FOREIGN KEY (category_id) REFERENCES food_categories(category_id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  INDEX idx_food_category_availability (category_id, availability),
  INDEX idx_food_name (food_name)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS student_carts (
  cart_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  student_id BIGINT UNSIGNED NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (cart_id),
  CONSTRAINT uq_student_cart UNIQUE (student_id),
  CONSTRAINT fk_student_carts_student FOREIGN KEY (student_id) REFERENCES students(student_id)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cart_items (
  cart_item_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  cart_id BIGINT UNSIGNED NOT NULL,
  food_id BIGINT UNSIGNED NOT NULL,
  quantity SMALLINT UNSIGNED NOT NULL,
  PRIMARY KEY (cart_item_id),
  CONSTRAINT uq_cart_food UNIQUE (cart_id, food_id),
  CONSTRAINT chk_cart_item_quantity CHECK (quantity BETWEEN 1 AND 10),
  CONSTRAINT fk_cart_items_cart FOREIGN KEY (cart_id) REFERENCES student_carts(cart_id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_cart_items_food FOREIGN KEY (food_id) REFERENCES food_items(food_id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS orders (
  order_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_code VARCHAR(32) NULL,
  student_id BIGINT UNSIGNED NOT NULL,
  total_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
  checkout_key VARCHAR(64) NULL,
  order_status ENUM('Pending','Confirmed','Accepted','Preparing','Ready for Pickup','Completed','Cancelled') NOT NULL DEFAULT 'Pending',
  payment_status ENUM('Pending','Successful','Failed','Refunded','Cancelled','Simulated','Cash on Pickup') NOT NULL DEFAULT 'Pending',
  pickup_time DATETIME NULL,
  pickup_slot VARCHAR(20) NULL,
  special_instructions VARCHAR(300) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (order_id),
  CONSTRAINT uq_orders_code UNIQUE (order_code),
  CONSTRAINT uq_orders_checkout_key UNIQUE (checkout_key),
  CONSTRAINT chk_order_amount_nonnegative CHECK (total_amount >= 0),
  CONSTRAINT fk_orders_student FOREIGN KEY (student_id) REFERENCES students(student_id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  INDEX idx_orders_student_date (student_id, created_at),
  INDEX idx_orders_status_pickup (order_status, pickup_time)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS order_items (
  order_item_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id BIGINT UNSIGNED NOT NULL,
  food_id BIGINT UNSIGNED NOT NULL,
  food_name_snapshot VARCHAR(100) NOT NULL,
  quantity SMALLINT UNSIGNED NOT NULL,
  unit_price DECIMAL(10,2) NOT NULL,
  subtotal DECIMAL(10,2) NOT NULL,
  PRIMARY KEY (order_item_id),
  CONSTRAINT chk_order_item_quantity CHECK (quantity BETWEEN 1 AND 10),
  CONSTRAINT chk_order_item_unit_price CHECK (unit_price >= 0),
  CONSTRAINT chk_order_item_subtotal CHECK (subtotal >= 0),
  CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES orders(order_id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_order_items_food FOREIGN KEY (food_id) REFERENCES food_items(food_id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT uq_order_food UNIQUE (order_id, food_id),
  INDEX idx_order_items_food (food_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS payments (
  payment_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id BIGINT UNSIGNED NOT NULL,
  student_id BIGINT UNSIGNED NOT NULL,
  payment_method VARCHAR(40) NOT NULL,
  transaction_reference VARCHAR(120) NULL,
  amount DECIMAL(10,2) NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'INR',
  payment_status ENUM('Pending','Successful','Failed','Refunded','Cancelled','Simulated','Cash on Pickup') NOT NULL DEFAULT 'Pending',
  gateway_order_id VARCHAR(80) NULL,
  gateway_payment_id VARCHAR(80) NULL,
  payment_date DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (payment_id),
  CONSTRAINT uq_payments_order UNIQUE (order_id),
  CONSTRAINT uq_payments_reference UNIQUE (transaction_reference),
  CONSTRAINT uq_payments_gateway_order UNIQUE (gateway_order_id),
  CONSTRAINT uq_payments_gateway_payment UNIQUE (gateway_payment_id),
  CONSTRAINT chk_payment_amount_nonnegative CHECK (amount >= 0),
  CONSTRAINT fk_payments_student FOREIGN KEY (student_id) REFERENCES students(student_id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_payments_order FOREIGN KEY (order_id) REFERENCES orders(order_id)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS payment_attempts (
  attempt_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  payment_id BIGINT UNSIGNED NOT NULL,
  attempt_number SMALLINT UNSIGNED NOT NULL,
  gateway_order_id VARCHAR(80) NULL,
  gateway_payment_id VARCHAR(80) NULL,
  payment_status ENUM('Pending','Successful','Failed') NOT NULL DEFAULT 'Pending',
  amount DECIMAL(10,2) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (attempt_id),
  CONSTRAINT uq_payment_attempt_number UNIQUE (payment_id, attempt_number),
  CONSTRAINT uq_payment_attempt_gateway_order UNIQUE (gateway_order_id),
  CONSTRAINT uq_payment_attempt_gateway_payment UNIQUE (gateway_payment_id),
  CONSTRAINT fk_payment_attempts_payment FOREIGN KEY (payment_id) REFERENCES payments(payment_id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT chk_payment_attempt_amount CHECK (amount >= 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS payment_webhook_events (
  event_id VARCHAR(120) NOT NULL,
  event_type VARCHAR(80) NOT NULL,
  payment_id BIGINT UNSIGNED NULL,
  received_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (event_id),
  CONSTRAINT fk_payment_webhook_payment FOREIGN KEY (payment_id) REFERENCES payments(payment_id)
    ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS pickups (
  pickup_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id BIGINT UNSIGNED NOT NULL,
  pickup_time DATETIME NOT NULL,
  pickup_status VARCHAR(30) NOT NULL DEFAULT 'Scheduled',
  pickup_token VARCHAR(40) NOT NULL,
  pickup_counter VARCHAR(100) NOT NULL DEFAULT 'Main Canteen',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (pickup_id),
  CONSTRAINT uq_pickups_order UNIQUE (order_id),
  CONSTRAINT uq_pickups_token UNIQUE (pickup_token),
  CONSTRAINT fk_pickups_order FOREIGN KEY (order_id) REFERENCES orders(order_id)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS queue_sequences (
  queue_date DATE NOT NULL,
  last_number INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (queue_date)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS queue_entries (
  queue_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id BIGINT UNSIGNED NOT NULL,
  queue_date DATE NOT NULL,
  queue_number VARCHAR(32) NOT NULL,
  queue_status ENUM('Waiting','Confirmed','Accepted','Preparing','Ready for Pickup','Completed','Cancelled') NOT NULL DEFAULT 'Waiting',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (queue_id),
  CONSTRAINT uq_queue_order UNIQUE (order_id),
  CONSTRAINT uq_queue_date_number UNIQUE (queue_date, queue_number),
  CONSTRAINT fk_queue_order FOREIGN KEY (order_id) REFERENCES orders(order_id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  INDEX idx_queue_active (queue_date, queue_status, created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS order_status_history (
  status_history_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id BIGINT UNSIGNED NOT NULL,
  order_status ENUM('Pending','Confirmed','Accepted','Preparing','Ready for Pickup','Completed','Cancelled') NOT NULL,
  changed_by_admin_id BIGINT UNSIGNED NULL,
  changed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (status_history_id),
  CONSTRAINT fk_status_history_order FOREIGN KEY (order_id) REFERENCES orders(order_id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_status_history_admin FOREIGN KEY (changed_by_admin_id) REFERENCES admins(admin_id)
    ON UPDATE CASCADE ON DELETE SET NULL,
  INDEX idx_status_history_order_time (order_id, changed_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS notifications (
  notification_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  student_id BIGINT UNSIGNED NOT NULL,
  order_id BIGINT UNSIGNED NULL,
  title VARCHAR(120) NOT NULL,
  message VARCHAR(500) NOT NULL,
  notification_type VARCHAR(40) NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  event_key VARCHAR(180) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (notification_id),
  CONSTRAINT uq_notifications_event_key UNIQUE (event_key),
  CONSTRAINT fk_notifications_student FOREIGN KEY (student_id) REFERENCES students(student_id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_notifications_order FOREIGN KEY (order_id) REFERENCES orders(order_id)
    ON UPDATE CASCADE ON DELETE SET NULL,
  INDEX idx_notifications_student_recent (student_id, created_at),
  INDEX idx_notifications_student_unread (student_id, is_read, created_at)
) ENGINE=InnoDB;

INSERT IGNORE INTO food_categories (category_name, description) VALUES
  ('Snacks', 'Quick bites and light meals'),
  ('Beverages', 'Hot and cold drinks'),
  ('Fast Food', 'Made-to-order fast food'),
  ('Breakfast', 'Breakfast dishes'),
  ('Meals', 'Rice and meal dishes');

INSERT INTO food_items (category_id, food_name, description, price, image, availability)
SELECT c.category_id, seed.food_name, seed.description, seed.price, seed.image, TRUE
FROM (
  SELECT 'Veg Sandwich' AS food_name, 'Freshly prepared vegetable sandwich with a light toasted crunch.' AS description, 40.00 AS price, 'sandwich' AS image, 'Snacks' AS category_name
  UNION ALL SELECT 'Coffee', 'A comforting cup of freshly brewed canteen coffee.', 20.00, 'coffee', 'Beverages'
  UNION ALL SELECT 'Burger', 'A classic canteen burger layered with vegetables and a savoury patty.', 60.00, 'burger', 'Fast Food'
  UNION ALL SELECT 'Masala Dosa', 'Golden dosa filled with spiced potato masala, served fresh.', 50.00, 'dosa', 'Breakfast'
  UNION ALL SELECT 'Veg Fried Rice', 'Wok-tossed rice with vegetables for a quick, satisfying meal.', 60.00, 'rice', 'Meals'
) AS seed
JOIN food_categories c ON c.category_name = seed.category_name
WHERE NOT EXISTS (SELECT 1 FROM food_items f WHERE f.food_name = seed.food_name);
