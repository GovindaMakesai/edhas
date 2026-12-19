# Interview questions and answers

Answers match this codebase. Keep them short.

1. How is the React screen organised?

One component, `App` in `frontend/src/App.jsx`. `view` switches Dashboard, Inventory, Issue Material, and Issue History. Stock, issues, and the form are `useState` values. There is no Redux and no React Router.

2. How does the frontend get data?

`loadData` calls `GET /api/items` and `GET /api/issues` with `fetch`, in parallel. Vite proxies `/api` to `http://127.0.0.1:8000`. After a successful issue it calls `loadData` again.

3. What does the create request send?

JSON: `item_id`, `quantity`, `department`, `employee_name`, and `remarks`. Empty remarks are sent as `null`. The field names match `MaterialController::store`.

4. Which HTTP methods are used?

GET for both lists. POST to create an issue. There is no PUT, PATCH, or DELETE.

5. Where are the routes?

`backend/routes/api.php`. Laravel adds the `/api` prefix in `RouteServiceProvider`. The three routes point at `MaterialController`.

6. What does the controller do?

`items` lists items ordered by code. `index` lists issues with the related item, newest `created_at` then newest `id`. `store` validates, then inserts the issue and reduces stock inside a transaction.

7. How are the models related?

`Item` `hasMany` `MaterialIssue`. `MaterialIssue` `belongsTo` `Item`. The history query uses `with('item:id,code,name')`.

8. What is the PostgreSQL shape?

`items`: id, unique code, name, quantity, minimum_quantity, timestamps. `material_issues`: id, unique reference, `item_id` foreign key, quantity, department, employee_name, nullable remarks, timestamps. Both quantities are unsigned integers.

9. What does the foreign key do?

`item_id` references `items.id`. An issue cannot point at a missing item. The migration creates that with `foreignId('item_id')->constrained('items')`. Validation also uses `exists:items,id`.

10. Why a transaction?

The issue row and the stock reduction must both succeed or both fail. `DB::transaction` wraps the lock, the insert, and the quantity update. If the quantity check throws, Laravel rolls the transaction back.

11. What does `lockForUpdate()` do?

Inside the transaction it runs `SELECT ... FOR UPDATE` on that item row. Another issue for the same item waits until this transaction commits or rolls back, then reads the updated quantity.

12. What race does that stop?

Two requests can both read quantity 10 and both try to issue 10. Without the lock, both could pass the check. With the lock, the second request sees the quantity left after the first commit and is rejected if it is no longer enough.

13. Was a concurrent race executed in testing?

No. The lock is in the controller, and the over-issue test showed a rejected request does not change stock. Two overlapping requests were not sent.

14. How is input validated?

The browser requires a material, a positive whole number, a quantity not above the loaded stock, a department, and an employee name. Laravel requires `item_id` as an existing integer, `quantity` as an integer of at least 1, `department` in Production, Quality, or Maintenance, `employee_name` up to 255 characters, and optional `remarks` up to 1000 characters. The locked row is checked again so the client cannot exceed the real stock.

15. Which status codes come back?

200 for the lists. 201 when an issue is created. 422 when validation fails or the quantity is above available stock. The 422 body has `message` and `errors`.

16. How are errors shown?

Laravel’s validation exception becomes the 422 JSON. The form reads `errors` and, if the request still fails, puts `message` in a toast. Client-side errors stay under the fields and do not call the API.

17. How is stock calculated?

There is no separate movements balance. `items.quantity` is the available stock. A successful issue subtracts the issued quantity on that row. The dashboard totals are sums and counts of the API payload, not hardcoded numbers.

18. How is low stock decided?

In the browser: 0 is Out of stock, greater than 0 and less than or equal to `minimum_quantity` is Low stock, otherwise In stock. Grinding wheels is seeded at 5 with a minimum of 5, so it is low stock immediately.

19. How is the issue reference built?

`ISS-` plus `YYYYMMDD` plus six random uppercase characters. The method repeats if that value already exists. The `reference` column is unique.

20. What would you improve, and what is intentionally absent?

Add authentication before exposing the API. A retry around a unique-reference collision would turn a rare database error into a second attempt. Reversals and item maintenance were left out because the assignment did not require create, edit, or delete of items. There is no login, and the API throttle is Laravel’s default `api` limiter of 60 requests a minute.
