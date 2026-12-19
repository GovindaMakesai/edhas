# Edhaas Material Issue Management

Store desk for workshop materials. The React screen lists live stock, issues a quantity to a department and an employee, and shows the ledger newest first. Laravel writes the issue and reduces `items.quantity` in one PostgreSQL transaction.

The assessment database is local PostgreSQL database `edhas`. It currently has the five seeded items, with Cutting inserts at 95 because one real issue of 5 already exists (`ISS-20261219-DFKE40`, employee `EDHAS`). Grinding wheels is 5 against a minimum of 5, so the screen marks it low stock.

## Stack

- PHP 8.1 and Laravel 10
- React 18 and Vite
- PostgreSQL 16

React fits a single operational screen. Laravel supplies validation, Eloquent, and transactions. PostgreSQL is the required database. The Supabase URL in the brief still contained `[YOUR-DATABASE-PASSWORD]`, so it was not used.

## Database

`backend/.env`:

```
DB_CONNECTION=pgsql
DB_HOST=127.0.0.1
DB_PORT=5432
DB_DATABASE=edhas
DB_USERNAME=postgres
DB_PASSWORD=postgres
```

Create the database if needed:

```
psql -h 127.0.0.1 -U postgres -c "CREATE DATABASE edhas;"
```

Tables:

- `items`: unique `code`, `name`, `quantity`, `minimum_quantity`, timestamps
- `material_issues`: unique `reference`, `item_id` foreign key to `items`, `quantity`, `department`, `employee_name`, nullable `remarks`, timestamps

Seeded rows:

| Code | Item | Opening quantity | Minimum |
| --- | --- | --- | --- |
| ITM001 | Cutting inserts | 100 | 20 |
| ITM002 | Drill bits | 50 | 10 |
| ITM003 | Lubricant (litres) | 80 | 15 |
| ITM004 | Grinding wheels | 5 | 5 |
| ITM005 | Safety gloves | 200 | 30 |

Re-running the seeder uses `updateOrCreate` and will reset those quantities. Do not run `migrate --seed` again on `edhas` if you need to keep the existing issue.

## Setup

From `backend`:

```
composer install
php artisan key:generate
php artisan migrate --seed
```

From `frontend`:

```
npm install
```

This machine loads `php.ini` from the project root through `PHPRC`. `extension=fileinfo` is enabled there so Composer can install Laravel. `pdo_pgsql` and `pgsql` are enabled as well.

## Run

Backend:

```
cd backend
php artisan serve --host=127.0.0.1 --port=8000
```

Frontend:

```
cd frontend
npm run dev
```

Open http://127.0.0.1:5173. Vite proxies `/api` to port 8000.

## API

- `GET /api/items` — stock, ordered by code. HTTP 200.
- `POST /api/issues` — create an issue and deduct stock. HTTP 201, or 422 when invalid.
- `GET /api/issues` — history, newest first. HTTP 200.

```json
{
  "item_id": 1,
  "quantity": 2,
  "department": "Production",
  "employee_name": "A. Kumar",
  "remarks": "optional"
}
```

Departments: Production, Quality, Maintenance. Quantity must be an integer of at least 1 and cannot exceed the locked row’s quantity.

## Verification

Destructive checks ran once against a separate database, `edhas_verify`, seeded from scratch. That database and its API process on port 8001 were removed afterwards. Database `edhas` was read before and after. It was still Cutting inserts 95 and the single issue `ISS-20261219-DFKE40`.

| Test | What was sent | Result |
| --- | --- | --- |
| 1 | Issue 10 Cutting inserts from a fresh seed of 100 | HTTP 201, reference `ISS-20261219-GANRHF`, quantity left 90 |
| 2 | Issue 91 while 90 remained | HTTP 422, message said stock was 90, quantity stayed 90, still 1 issue |
| 3 | Quantity 0 | HTTP 422, “must be at least 1”, quantity stayed 90, still 1 issue |
| 4 | Quantity -3 | HTTP 422, “must be at least 1”, quantity stayed 90, still 1 issue |
| 5 | Issue the remaining 90 | HTTP 201, reference `ISS-20261219-MYWIQH`, quantity left 0 |
| 6 | Read the API again | Cutting inserts still 0. History returned the 90-unit issue first, then the 10-unit issue. Both had `created_at` |

Test 5’s zero quantity was not opened in the browser, because that row existed only in the disposable database. The React rule is: quantity `<= 0` renders Out of stock (red); quantity above 0 and at or below the minimum renders Low stock (amber). On `edhas`, Grinding wheels is the amber row.

The React form also blocks an empty, zero, negative, or non-integer quantity, and a quantity above the stock it has loaded, before `fetch`. Those browser messages were not clicked in this run. Tests 3 and 4 above are the API results.

## AI assistance

The Laravel API, React screen, and these notes were drafted with Cursor’s coding agent. The behaviour above was checked against the code and the HTTP results, not taken from the model’s description alone.

## Known limitations

- No authentication.
- No create, edit, or delete for items or issues.
- No issue reversal.
- No charts.
- Search filters the rows already loaded. It is not a separate API.
- A duplicate random reference is rejected by the unique column rather than retried after a database error.
- Two overlapping issue requests were not fired in the test. The stock path uses `lockForUpdate()` inside `DB::transaction`.

## Interview notes

- `INTERVIEW_DEMO.md` — spoken walkthrough
- `INTERVIEW_QA.md` — 20 questions with answers taken from this code
