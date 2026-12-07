# Smart Canteen Management System

## Database Testing

### 1. Introduction

Database testing is performed to ensure that the database of the Smart Canteen Management System works correctly. It checks table creation, data insertion, primary keys, foreign keys and data retrieval.

### 2. Testing Objectives

- To verify that all database tables are created successfully.
- To check primary key and foreign key constraints.
- To verify that student and food details are stored correctly.
- To test order, payment and pickup information.
- To ensure that data can be retrieved using SQL queries.

### 3. Testing Methods

**1. Table Creation Testing**

Checks whether all six tables are created successfully:
- STUDENT
- FOOD_ITEM
- ORDERS
- ORDER_ITEM
- PAYMENT
- PICKUP

**2. Primary Key Testing**

Checks whether each table has a unique primary key to identify every record.

**3. Foreign Key Testing**

Checks the relationships between tables:
- STUDENT and ORDERS
- ORDERS and ORDER_ITEM
- FOOD_ITEM and ORDER_ITEM
- ORDERS and PAYMENT
- ORDERS and PICKUP

**4. Data Insertion Testing**

Checks whether student details, food items and other records are inserted successfully.

**5. Data Retrieval Testing**

Checks whether stored information can be displayed using SELECT queries.

### 4. Test Cases

| Test Case | Description | Expected Result |
|---|---|---|
| TC01 | Create database | Database created successfully |
| TC02 | Create STUDENT table | Table created successfully |
| TC03 | Insert student details | Student record inserted |
| TC04 | Insert food items | Food records inserted |
| TC05 | Check primary key | Duplicate IDs not allowed |
| TC06 | Check foreign key | Invalid references rejected |
| TC07 | Retrieve student details | Student details displayed |
| TC08 | Retrieve food details | Food items displayed |

### 5. SQL Testing Queries

**Display student details**
```sql
SELECT * FROM STUDENT;
```

**Display food items**
```sql
SELECT * FROM FOOD_ITEM;
```

**Display order details**
```sql
SELECT * FROM ORDERS;
```

**Display payment details**
```sql
SELECT * FROM PAYMENT;
```

**Display pickup details**
```sql
SELECT * FROM PICKUP;
```

### 6. Expected Testing Results

- All six database tables should be created successfully.
- Student and food item records should be inserted correctly.
- Primary key constraints should prevent duplicate IDs.
- Foreign key constraints should maintain relationships between tables.
- SELECT queries should retrieve the stored records correctly.

### 7. Conclusion

Database testing helps ensure that the Smart Canteen Management System stores and manages information correctly. It verifies the database structure, relationships and data retrieval operations. This makes the system more reliable and efficient.
