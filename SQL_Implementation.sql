
-- SMART CANTEEN MANAGEMENT SYSTEM
-- Database Implementation

CREATE DATABASE smart_canteen;
USE smart_canteen;

-- 1. STUDENT TABLE
CREATE TABLE STUDENT (
    student_id INT PRIMARY KEY AUTO_INCREMENT,
    student_name VARCHAR(100) NOT NULL,
    email VARCHAR(100) UNIQUE,
    phone VARCHAR(15)
);

-- 2. FOOD ITEM TABLE
CREATE TABLE FOOD_ITEM (
    food_id INT PRIMARY KEY AUTO_INCREMENT,
    food_name VARCHAR(100) NOT NULL,
    price DECIMAL(10,2) NOT NULL,
    category VARCHAR(50)
);

-- 3. ORDERS TABLE
CREATE TABLE ORDERS (
    order_id INT PRIMARY KEY AUTO_INCREMENT,
    student_id INT,
    order_date DATETIME DEFAULT CURRENT_TIMESTAMP,
    total_amount DECIMAL(10,2),
    order_status VARCHAR(30),
    FOREIGN KEY (student_id)
        REFERENCES STUDENT(student_id)
);

-- 4. ORDER ITEM TABLE
CREATE TABLE ORDER_ITEM (
    order_item_id INT PRIMARY KEY AUTO_INCREMENT,
    order_id INT,
    food_id INT,
    quantity INT NOT NULL,
    subtotal DECIMAL(10,2),
    FOREIGN KEY (order_id)
        REFERENCES ORDERS(order_id),
    FOREIGN KEY (food_id)
        REFERENCES FOOD_ITEM(food_id)
);

-- 5. PAYMENT TABLE
CREATE TABLE PAYMENT (
    payment_id INT PRIMARY KEY AUTO_INCREMENT,
    order_id INT UNIQUE,
    payment_date DATETIME DEFAULT CURRENT_TIMESTAMP,
    amount DECIMAL(10,2),
    payment_method VARCHAR(30),
    payment_status VARCHAR(30),
    FOREIGN KEY (order_id)
        REFERENCES ORDERS(order_id)
);

-- 6. PICKUP TABLE
CREATE TABLE PICKUP (
    pick_id INT PRIMARY KEY AUTO_INCREMENT,
    order_id INT UNIQUE,
    pickup_time DATETIME,
    pickup_status VARCHAR(30),
    pickup_token VARCHAR(30),
    FOREIGN KEY (order_id)
        REFERENCES ORDERS(order_id)
);

-- INSERT SAMPLE STUDENT
INSERT INTO STUDENT
(student_name, email, phone)
VALUES
('Rahul', 'rahul@gmail.com', '9876543210');

-- INSERT FOOD ITEMS
INSERT INTO FOOD_ITEM
(food_name, price, category)
VALUES
('Veg Sandwich', 40, 'Snacks'),
('Coffee', 20, 'Beverages'),
('Burger', 60, 'Fast Food');

-- VIEW TABLE DATA
SELECT * FROM STUDENT;
SELECT * FROM FOOD_ITEM;
SELECT * FROM ORDERS;
SELECT * FROM ORDER_ITEM;
SELECT * FROM PAYMENT;
SELECT * FROM PICKUP;
