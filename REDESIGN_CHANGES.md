# Redivio redesign: what changed

31 December 2026. Based on `redivio_core-main.zip` as received on 30 December 2026.

This is a design change. Buttons, steps, saved data, permissions and accounting logic are the same. There are **no new migrations** and **no new packages**.

## Before you merge

1. **If you changed the code after 30 December, merge this in. Do not copy it over your version.**
2. Try it on a test copy first.
3. Run `python manage.py collectstatic --no-input`. The compiled CSS is already in the zip.
4. If you edit a template or a class: `npm install`, then `npm run build:css`, then raise the `?v=` number (now `20261231v15`) everywhere it appears.
5. Run `python manage.py test apps.core.tests_critical_paths`. All 11 pass here.

`node_modules` and `__pycache__` are not in the zip.

## Changes on the server side

Both only read data, and both only add a field to an existing response.

| File | Added |
| :--- | :--- |
| `apps/core/views.py` | `_sales_line()`, returned as `sales_line` by the executive insights API. It feeds the line graph on Home. |
| `apps/wms/views.py` | `bins` in `wms_stats` (the first 60 bins, full or free). It feeds the storage bins picture on Stock Levels. |

## New files

| File | What it does |
| :--- | :--- |
| `static/js/modules/charts.js` | All graphs and pictures, without a chart library |
| `static/js/core/overview.js` | The strip of key figures at the top of the pages |
| `static/js/core/submenu.js` | The row of tabs at the top of each module |
| `static/css/redivio_auth.css` | Sign-in and sign-up pages |
| `static/brand/` | Logos for the four modules and the Redivio sign, light and dark |
| `static/brand/channels/` | Logos of the seven sales channels |

`static/` here means `redivio_project/static/`. Most of the look is in `static/css/redivio_cozy.css`.

## Removed

The Classic UI and its switch button: `static/css/redivio_theme.css`, `templates/components/dashboard.html`, `header.html` and `sidebar.html`.

**These had links only in Classic. They now have a tab and a side menu entry in the new design:**

- Contracting: Cost Sheets, Checks, Site Custody
- Point of Sale: Direct Stock Move, Recipes & BOM (only for people with the `pos_recipes` permission, as in Classic)
- The bell: a "My tasks" list with Mark Done and Open Document, and an "Alerts" list with Done, Later and Delete

## What users will notice

- Three colours: black, white and blue (`#3360BC`), in light and dark mode.
- Soft green, yellow and red for healthy, keep an eye on it, and needs action.
- Badges such as "Optimal" and "Action required" now follow the real number. Some were fixed text before.
- Status colours: Unpaid is yellow (was red) and Cancelled is grey (was red).
- Key figures at the top of the pages, and tabs for each module's sub menu.
- Pictures instead of ring charts: storage bins, coins, a contract sheet, a sales funnel, and one picture per sales channel.
- One icon style. The logo is the name on laptops and the sign on phones.
- Org chart lines now reach every box.
- Phones get a real phone layout. `base.html` had no `viewport` tag before. The side menu slides over the page.

## Bugs fixed on the way

- Open purchase orders on Home, and Total Spend and the vendor shares in Procurement, showed 0 when `grand_total` was `"0.00"`. They now use `total_amount` in that case.
- Buttons, tabs and badges no longer break onto two lines.
- Lists are no longer cut off by a second scroll bar inside the page.
- "Open Document" in My tasks led to a blank page and called a function that does not exist (`openEditModal`). It now opens the purchase order, sales order or bill.
- Stock Moves said "Empty Inventory" while it was still loading. Opened from the Inventory address, it never loaded at all.
- The print and edit buttons on stock moves showed only under a mouse, so phones could not reach them. They always show now.
- In the purchase order window, the exchange rate box ran under the Shipping Terms box.

## Found in the original code, not changed

Please look at the first two before a client uses the system.

1. **Sign-up accepts the code `1234` for anyone** (`apps/core/views.py`, line 410).
2. **The sign-up API does not check that the email code was verified**, and it falls back to a default password when none is sent (same file).
3. The payment and project forms open with empty lists if their data has not loaded yet.
4. Some dates show "02:00 AM".
5. On Home, the Vendors, Customers, Projects and POS tiles show 0 until their module has been opened.

## What was tested

- Every page and pop-up compared with the original for missing buttons and words.
- All 54 pages opened one by one, with no script errors, blank pages or failed requests.
- Light and dark, English and Arabic, laptop and phone sizes, with made-up data on a local copy.
- **Not tested:** a real phone, the live server, and real company data.

The design rules are in section 3 of `DEVELOPER_GUIDE.md`.
