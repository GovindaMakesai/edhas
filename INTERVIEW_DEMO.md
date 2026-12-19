# Interview demonstration script

Speak this in your own pace. The live database is `edhas`. Do not issue a large quantity during the interview. A successful deduction was already verified on a disposable database and then removed.

## Introduction

This is MaterialFlow, a material issue desk for a workshop store. A storekeeper can see what is in stock, issue material to a department, and look up who received it.

The problem is that stock and the issue slip have to change together. If the system saves the issue but does not reduce stock, the books are wrong. If two people issue the last units at the same time, both might be told the stock is available. The application records the issue and reduces the quantity in one database transaction, and it locks the item row while it does that.

## Stack

The interface is React 18, built with Vite. It talks to a Laravel 10 API on PHP 8.1. The data is in PostgreSQL 16.

React is a direct fit for one operational screen: stock, a form, and a ledger. Laravel gives validation, Eloquent, and database transactions without a large custom backend. PostgreSQL is the database the assignment asked for. The supplied Supabase URL still had the placeholder password, so this copy uses a local PostgreSQL database named `edhas`.

## Database

There are two application tables.

`items` holds the item code, name, current quantity, and minimum quantity. The code is unique. The five seeded materials are Cutting inserts, Drill bits, Lubricant (litres), Grinding wheels, and Safety gloves.

`material_issues` holds the issue. `item_id` is a foreign key to `items`. Each issue also has a unique reference, quantity, department, employee name, optional remarks, and `created_at` / `updated_at`.

One item has many issues. One issue belongs to one item. Eloquent expresses that as `Item::issues()` and `MaterialIssue::item()`.

## API

All routes are in `routes/api.php` and are handled by `MaterialController`.

- `GET /api/items` returns the five stock rows, ordered by code.
- `POST /api/issues` validates the request, locks the item, writes the issue, and subtracts the quantity.
- `GET /api/issues` returns history, newest first, with the item name joined in.

A successful create returns HTTP 201. A validation failure or an over-issue returns HTTP 422. The lists return HTTP 200.

## Frontend

There is one React component, `App`, in `frontend/src/App.jsx`. It is not a multi-package router. A `view` state switches among Dashboard, Inventory, Issue Material, and Issue History.

On load it calls both GET endpoints. The form state is plain React state. After a successful POST it reloads both lists, so the stock card and the history come from the server again. Nothing in the inventory tables is hardcoded.

## Issuing flow

The storekeeper opens Issue Material, chooses a material, and the panel on the side shows that item’s current quantity from the items already loaded. They enter a quantity, a department, and an employee name. Remarks are optional.

Departments are only Production, Quality, and Maintenance.

The browser checks that a material is selected, the quantity is a positive whole number, it does not exceed the quantity on screen, the department is chosen, and the employee name is not blank. If that fails, it shows the message and does not call the API.

If the browser check passes, the POST body is:

```json
{
  "item_id": 1,
  "quantity": 10,
  "department": "Production",
  "employee_name": "Verify Tester",
  "remarks": "qty 10"
}
```

Laravel validates the same fields again. `quantity` must be an integer of at least 1. Inside a transaction it loads the item with `lockForUpdate()`. If the requested quantity is now greater than the locked row’s quantity, it throws a validation error. That rolls the transaction back, so no issue row is inserted and the quantity is not changed.

If the quantity is allowed, it creates the issue with a reference like `ISS-20261219-GANRHF`, then sets `quantity` to the old quantity minus the issued quantity and saves the item. Both writes commit together.

The reference is `ISS-`, the date, and six random letters. The code checks that the reference is not already used, and the column is also unique.

## Low stock

The screen does not store a separate status. It derives it:

- quantity 0 or below: Out of stock, red
- quantity above 0 and at or below the minimum: Low stock, amber
- otherwise: In stock, green

On the current assessment data, Grinding wheels is 5 with a minimum of 5, so it is the amber low-stock row. Cutting inserts is 95 against a minimum of 20, so it is in stock.

## Persistence

Stock and issues are PostgreSQL rows. Refreshing the browser only calls the two GET endpoints again. There is no local inventory cache that outlives the page.

## Live sequence, about four minutes

Use http://127.0.0.1:5173 with the API on port 8000. Leave `edhas` as it is. Do not issue stock in this sequence.

1. Open the dashboard. Say that the four numbers are counted from `GET /api/items` and `GET /api/issues`. On this database that is 5 items, 430 units, 1 low-stock item, and 1 issue. 430 is 95 + 50 + 80 + 5 + 200.

2. Open Inventory. Point at Grinding wheels, code ITM004, quantity 5, minimum 5, amber Low stock. Point at Cutting inserts, ITM001, quantity 95, green In stock. Say the colour is calculated in the browser from quantity and minimum. It is not a column in the database.

3. Open Issue Material. Choose Cutting inserts. The side panel should show 95 and In stock. Say this number is the quantity from the items response, shown read-only.

4. Enter quantity 0, any department, and any employee name, then press Confirm Material Issue. The form should say “Enter a positive whole number.” and should not add a row. Then change the quantity to 200. It should say it cannot exceed available stock (95). Still no new issue.

5. Open Issue History. The top row should be `ISS-20261219-DFKE40`, 5 Cutting inserts, Production, employee EDHAS. Say the API orders by `created_at` descending, then id descending.

6. Refresh the browser. The same stock and the same issue should come back, because both are read again from PostgreSQL.

If the interviewer asks to see a save, issue 1 Safety gloves to Production in your name, then show Safety gloves move from 200 to 199 and the new reference at the top of history. Say that a larger deduction was already proven on a disposable database: 10 Cutting inserts took a fresh seed from 100 to 90, an issue of 91 was rejected, and issuing the remaining 90 left 0. That disposable database was deleted. Do not repeat those steps on `edhas`.

## Limitations

There is no login. Anyone who can reach the API can issue stock. Items cannot be created, edited, or deleted in the UI, because the assignment did not ask for that. There is no edit or reversal of an issue. The reference collision check is a read, not a lock; the unique column is the hard guarantee, and a collision would fail the request instead of retrying forever. Concurrency is protected by the row lock for stock, which was reviewed in code and supported by the rejected over-issue test. Two overlapping requests were not fired at the same time in the test run.
