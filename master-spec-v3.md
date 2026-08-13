# Ladies Ethnic Wear Manufacturing Software — Master Specification (v3, Final)

## 1. Business Context

Ladies ethnic wear manufacturing business. Orders come via field visits (with samples) or WhatsApp (repeat/new orders from existing parties). Production is handled by karigars (artisans) who each specialize in specific designs — Vibhor, Rashid, Mirdul currently. Core problems being solved: no financial visibility, no fabric tracking, no production visibility — all caused by lack of a unique ID/traceable record system (everything currently runs on verbal communication and memory).

**Finance/Expense module is explicitly OUT OF SCOPE for this version** — will be built in Phase 2 after this system is stable.

---

## 2. User Roles

| Role | Access |
|---|---|
| **Owner (Admin)** | Full access — all modules, dashboard, approvals, setup |
| **Coordinator** | Order entry, fabric management, kitting, QC, dispatch |
| **Karigar** (Vibhor, Rashid, Mirdul) | Only their assigned orders — 3-step status updates via simple mobile interface |
| **Fabric In-charge** (future role, not built now, but design DB to allow adding this role later) | Fabric inward/outward entry |

---

## 3. Core Modules

### 3.1 Design Master (BOM) — Foundation Module, Build First

Admin defines every design before it can be used in orders.

Fields per design:
- Design Name/Code
- Design Photo (upload)
- Item breakdown (Kurti/Bottom/Dupatta/etc. — flexible, not fixed to these 3)
- Per item: assigned Karigar, Fabric type + quantity per piece, Lace/trim type + quantity per piece
- **Per-piece fabric consumption is stored here** — this drives Expected Pieces calculation (see 3.4) and the Kitting Checklist (see 3.5)

Multi-karigar designs are natively supported — a single design can have different items assigned to different karigars.

---

### 3.2 Stock Items (Fabric & Trims Inventory)

Simplified running-balance pool system — no historical batch tracking on inward stock (not feasible for current business). Batch/Issue ID is generated **only at the point of issue to a karigar**.

Fields:
- Stock Item Name (fabric type like Cambric, Voile, or Lace, or any trim — flexible, admin can add any item type anytime)
- Unit (meter/pcs)
- Current Balance (running total: inward additions increase it, issues decrease it)

**Fabric Inward Entry:**
- Stock Item, Quantity, Supplier, Cost (optional, for future finance use), Date Received
- Optionally linked to a specific Order (if procured for that order specifically) or general stock

**Fabric Procurement (when ordering more fabric):**
- Stock Item, Quantity Ordered, Supplier, Expected Arrival Date, Linked Order(s) if applicable
- Status: Pending / Received
- **System auto-alerts on dashboard when Expected Arrival Date is reached/crossed and status is still Pending**

---

### 3.3 Order Management

**Order Creation Fields:**
- Order ID (auto: `ORD-2026-001`)
- Job Type: **Customer Order** or **Stock Production** (no party required for Stock Production)
- Party (dropdown + "Add New"; skip if Stock Production)
- Order Source: Field Visit / WhatsApp (skip if Stock Production)
- Design (select from Design Master — photo displays for confirmation)
- Quantity per item (system auto-splits into **Line Items** per karigar based on Design Master)
- Order Date (auto)
- Expected Delivery Date

**Line Items:** Each order auto-generates one line item per (design-item × karigar) combination. Each line item has its own status pipeline, fabric issue, and tracking. Order-level status = aggregate of all line item statuses.

**Order Status Pipeline (per line item):**
```
Order Received → Fabric Check → Fabric Procurement (if needed) → 
Fabric Partially/Fully Issued → Fabric Received (by karigar) → 
Fabrication (incl. optional dyeing checkpoint) → Packing Done → 
QC → Packed → Dispatched (partial or full) → Closed
```

**Order Editing:**
- Design, Karigar assignment, and Quantity are all editable after order creation
- On edit: system recalculates fabric/lace requirements and regenerates the kitting checklist automatically
- **Edit History Log** maintained per order — records what was changed, when, by whom (e.g., "Design changed from Design#1 to Design#2 on [date]")
- If fabric was already issued before the edit, system flags a warning to coordinator ("Fabric already issued under old design — review needed") but does not block the edit

**Order Cancellation → Stock Conversion:**
- Action: "Cancel & Convert to Stock"
- Effect: Job Type switches from Customer Order to Stock Production, Party field cleared, order continues through production pipeline normally, finished pieces land in Finished Goods Inventory instead of being dispatched to a party
- Original party/order details retained in Edit History Log for reference (not deleted)

**Quantity Flexibility:**
- "Ordered Qty" and "Actual Delivered Qty" are separate fields — variance between them (received from karigar, or dispatched) is treated as normal, not an error. No blocking validation on quantity mismatches.

---

### 3.4 Fabric Issue & Expected Pieces Calculation

When coordinator issues fabric to a karigar for a line item:

- System shows: **Required for full order** (e.g., "100 pcs needs 250m") vs **Currently Available in stock**
- Coordinator issues whatever quantity is available (full or partial)
- **System auto-calculates Expected Pieces from issued quantity:**
  `Expected Pieces = Meters Issued ÷ Per-piece consumption (from Design Master)`
  Example: 300m issued ÷ 2.5m per piece = ~120 expected pieces
- This expected-pieces figure is shown alongside the line item at all times, so coordinator/owner always know "based on what's been issued, how many pieces should come back"
- If issue is partial, remaining requirement is tracked as **Pending Issue** (e.g., "150m still pending") and appears in a dashboard follow-up list; when more fabric becomes available, coordinator issues the remainder against the same line item (cumulative tracking, multiple issue entries per line item allowed)
- Each issue transaction generates an **Issue ID** (the traceable record point for that fabric batch)

---

### 3.5 Kitting Checklist

Auto-generated from Design Master BOM at the point of fabric issue. Coordinator-only responsibility (karigar does not confirm receipt in-system).

Example:
```
Order ORD-045 — Rashid — Kurti (100 pcs)
☐ Cambric — 250m (or partial amount being issued)
☐ Lace — 200m
```
"Issue Complete" cannot be marked until every checklist item is ticked — prevents forgotten items (fabric issued but lace forgotten, etc.).

---

### 3.6 Karigar Interface (Mobile-first, Simple)

**Only 3 status steps per line item**, shown as WhatsApp-style cards:
1. **Fabric Received**
2. **Fabrication** (covers stitching, dyeing, finishing — all as one stage)
   - Optional side-action within this stage: "Dyeing Sample Ready" button (with optional photo) → notifies Owner for approval/rejection. This does NOT block or add to the karigar's 3-step flow; it's a parallel notification.
3. **Packing Done** — triggers mandatory popup:
   ```
   Leftover Fabric?
   ○ Fully Used
   ○ Returning to Store — [enter meters]
   ○ Keeping for Next Order — [enter meters]
   ```
   Must be filled before order can be marked packed.

Karigar interface shows only their assigned line items, large tap targets, minimal text, optional photo upload.

---

### 3.7 Received From Karigar & Dispatch (Partial Support)

**Received from Karigar:** Multiple entries allowed per line item/order (e.g., 100 pcs today, 100 pcs next week). System tracks cumulative total received vs ordered quantity.

**QC:** Same as before — spot-check a sample (e.g., 4-5 pcs), Pass/Fail with reason if failed.

**Dispatch:** Multiple partial dispatch entries allowed per order — Delivery Partner, Date, Pieces Dispatched. System tracks cumulative dispatched vs total. Order auto-closes when dispatched quantity reasonably matches final produced quantity (no strict validation given natural quantity variance).

---

### 3.8 Owner Dashboard

Single-screen overview:
- Orders: Pending / In-Progress / Delivered counts (this month)
- Karigar-wise load: orders per karigar, days pending, oldest flagged
- **Per pending order, 2 delay timers:**
  1. Order Age (since order created)
  2. Fabric-to-Karigar Age (since fabric was issued to karigar)
- Fabric alerts: overdue procurement (expected date crossed), pending partial issues waiting to be completed
- Stock Production / Finished Goods Inventory snapshot (available stock not yet allocated to any party)
- Edit history / cancelled-to-stock conversions log (recent activity)

---

### 3.9 Notifications/Alerts

- Fabric procurement overdue (expected date crossed, still pending)
- Partial fabric issue pending (remainder needs to be issued once available)
- Dyeing approval pending (owner action needed)
- Order ready for QC
- Order delivery date crossed (delay alert)

---

## 4. Database Structure (Key Tables)

**Designs**
`design_id, name, photo_url, created_date`

**Design_Items** (BOM line items per design)
`design_item_id, design_id, item_name (Kurti/Bottom/etc.), assigned_karigar_id, fabric_type, fabric_qty_per_piece, lace_type, lace_qty_per_piece, other_trims`

**Stock_Items**
`stock_item_id, name, unit, current_balance`

**Fabric_Inward**
`inward_id, stock_item_id, quantity, supplier, cost, date_received, linked_order_id (nullable)`

**Fabric_Procurement**
`procurement_id, stock_item_id, quantity_ordered, supplier, expected_date, status (pending/received), linked_order_id`

**Orders**
`order_id, job_type (customer/stock), party_id (nullable), source, design_id, total_qty, order_date, expected_delivery, status`

**Order_Line_Items**
`line_item_id, order_id, design_item_id, karigar_id, qty_ordered, qty_received_cumulative, qty_dispatched_cumulative, status, current_stage`

**Order_Edit_History**
`edit_id, order_id, field_changed, old_value, new_value, changed_by, timestamp`

**Fabric_Issue**
`issue_id, line_item_id, stock_item_id, quantity_issued, expected_pieces, issue_date, is_partial (bool)`

**Kitting_Checklist**
`checklist_id, issue_id, item_name, required_qty, is_ticked`

**Fabric_Reconciliation** (filled by karigar at Packing Done)
`line_item_id, leftover_action (fully_used/returned/kept), leftover_qty`

**Dyeing_Approvals**
`approval_id, line_item_id, status (approved/rejected), photo_url, reason, timestamp`

**QC_Records**
`qc_id, line_item_id, pieces_checked, result, reason, checked_by, timestamp`

**Received_From_Karigar**
`receive_id, line_item_id, qty_received, date`

**Dispatch**
`dispatch_id, order_id, dispatch_date, delivery_partner, pieces_dispatched`

**Parties**
`party_id, name, contact_number, address`

**Karigars**
`karigar_id, name, contact_number, login_credentials`

---

## 5. Tech Stack Recommendation

- **Frontend:** React (owner/coordinator dashboard, desktop-first), same app with simplified mobile-responsive views for karigar role
- **Backend:** Node.js/Express REST API
- **Database:** PostgreSQL (Supabase recommended — built-in auth, easy setup, good for small team)
- **Auth:** Role-based; phone number + OTP for karigars (simplest), email/password for owner/coordinator
- **Hosting:** Free/low-cost tier to start (Vercel for frontend, Railway/Supabase for backend+DB) — sufficient for 4-6 users

---

## 6. Build Priority Order

1. Design Master (BOM) + Stock Items — foundational, everything depends on this
2. Order Management (creation, line items, editing, cancellation-to-stock)
3. Fabric Issue + Expected Pieces calculation + Kitting Checklist
4. Karigar mobile interface (3-step flow + dyeing side-action + leftover fabric popup)
5. Received-from-Karigar + QC + Dispatch (partial support throughout)
6. Owner Dashboard (dual-timer, alerts, karigar load view)
7. Notifications/Alerts layer
8. *(Deferred to Phase 2)* Finance/Expense tracking, Stock allocation-to-order linking

---

*This is the final specification for Phase 1 development. Finance module and detailed stock-allocation tracking are explicitly deferred to Phase 2.*
