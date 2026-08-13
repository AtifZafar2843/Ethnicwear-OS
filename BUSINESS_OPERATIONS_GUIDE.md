# 👔 EthnicWear OS — Complete Feature & Business Operations Manual

Welcome to **EthnicWear OS**, a business management software engineered specifically for **Ladies Ethnic Wear Manufacturing** businesses in India (Kurti, Anarkali, Salwar Suits, Lehenga Sets, Bottoms, and Dupattas).

This guide provides a comprehensive breakdown of **all features** built into this software, how each user role operates the system, and step-by-step instructions for managing your daily manufacturing workflow.

---

## 📑 Table of Contents
1. [Business Context & Core Problems Solved](#1-business-context--core-problems-solved)
2. [Software Feature Summary](#2-software-feature-summary)
3. [User Roles & Access Permissions](#3-user-roles--access-permissions)
4. [Step-by-Step Daily Business Operations Workflow](#4-step-by-step-daily-business-operations-workflow)
   - [Step A: Defining Master Data & Design BOM](#step-a-defining-master-data--design-bom)
   - [Step B: Receiving & Entering Orders](#step-b-receiving--entering-orders)
   - [Step C: Issuing Fabric & Kitting to Karigars](#step-c-issuing-fabric--kitting-to-karigars)
   - [Step D: Karigar Mobile Execution (3-Step Flow)](#step-d-karigar-mobile-execution-3-step-flow)
   - [Step E: Spot Quality Control (QC) & Dispatch](#step-e-spot-quality-control-qc--dispatch)
   - [Step F: Owner Dashboard & Dual Delay Timers](#step-f-owner-dashboard--dual-delay-timers)
5. [Deep Dive into Special Core Mechanics](#5-deep-dive-into-special-core-mechanics)
6. [Frequently Asked Questions & Operations FAQ](#6-frequently-asked-questions--operations-faq)

---

## 1. Business Context & Core Problems Solved

In traditional ethnic wear manufacturing, orders are taken via WhatsApp or field visits, and fabric handoffs to karigars (artisans) are communicated verbally. This causes 3 major business failures:
1. **Zero Visibility into Production**: You don't know which karigar is holding which batch or why a set is delayed.
2. **Fabric Wastage & Loss**: No traceable record of fabric issued vs pieces expected back, leading to unexplained fabric shortages.
3. **Kitting Failures**: Karigars receive fabric but forget to take matching laces, buttons, or trims, causing work standstills.

**EthnicWear OS** solves all three problems by introducing traceable IDs (`ORD-2026-001`, `ISSUE-0001`), multi-karigar line item auto-splitting, forced kitting checklists, auto-calculated expected piece yields, and dual delay timers.

---

## 2. Software Feature Summary

| Module | Core Feature | What It Does For Your Business |
|---|---|---|
| **Design Master (BOM)** | Multi-Component BOM Generator | Defines per-piece fabric consumption (e.g. 2.5m Cambric per Kurti, 2.0m Rayon per Bottom) and assigns specific karigars per component. |
| **Stock Items** | Running Balance Inventory Pool | Tracks real-time fabric balances (meters) and trim stock (pcs). Supports inward additions and procurement orders with overdue arrival alerts. |
| **Order Management** | Auto Line-Item Splitting | Customer & Stock Production order entry. Automatically splits multi-item sets into separate line items assigned to respective karigars. |
| **Fabric Issue** | Expected Pieces Auto-Calculation | Automatically calculates expected pieces yield (\(\text{Meters Issued} \div \text{Per-piece consumption}\)) and supports partial cumulative issues. |
| **Kitting Checklist** | Mandatory Kitting Gate | Auto-generates a checklist for Fabric, Lace, and Trims at issue time. **Blocks "Issue Complete" until every item is ticked off**. |
| **Karigar Interface** | WhatsApp-Style 3-Step Workspace | Ultra-simple mobile view with ONLY 3 steps: (1) Fabric Received → (2) Fabrication → (3) Packing Done. Includes Dyeing Sample photo side-action and Leftover Fabric prompt. |
| **QC & Dispatch** | Cumulative Receipts & Spot QC | Tracks partial piece receipts from karigars, spot-check QC pass/fail results, and partial dispatches via local transport or courier. |
| **Owner Dashboard** | Dual Delay Timers & Action Alerts | Executive dashboard displaying **Order Age** (since created) and **Fabric-to-Karigar Age** (since fabric handed over) separately, plus urgent alerts. |
| **Order Editing** | Audit Trail History Log | Allows post-creation edits to design, quantity, or delivery date. Logs all edits in an audit history log and warns if fabric was already issued. |
| **Order Cancellation** | Cancel & Convert to Stock | Converts cancelled party orders into Stock Production so production continues normally and finished goods land in stock inventory. |

---

## 3. User Roles & Access Permissions

The software supports 4 distinct user roles to ensure security and operational clarity:

```
                  ┌─────────────────────────────────────────┐
                  │            👑 OWNER (Admin)             │
                  │   Full access: Dashboard, Master Data,  │
                  │   Approvals, RLS User Management, Logs  │
                  └────────────────────┬────────────────────┘
                                       │
                  ┌────────────────────┴────────────────────┐
                  │         📋 PRODUCTION COORDINATOR       │
                  │   Order Creation, Fabric Issue, Kitting │
                  │   Checklists, Inward Stock, QC, Dispatch│
                  └────────────────────┬────────────────────┘
                                       │
                  ┌────────────────────┴────────────────────┐
                  │       🧵 KARIGARS (Vibhor, Rashid...)    │
                  │   Mobile-only: See assigned items only, │
                  │   3-step updates, Leftover fabric input │
                  └─────────────────────────────────────────┘
```

1. **Owner (Admin)**: Has complete oversight. Views Executive Dashboard, Dual Delay Timers, Karigar Workload grid, approves dyeing sample photos, edits BOM designs, and manages system users.
2. **Coordinator**: Manages daily factory operations — creates orders, receives fabric inward, performs kitting checks, issues fabric, records karigar piece receipts, performs spot QC, and logs dispatches.
3. **Karigar (Artisan)**: Mobile-first view designed for smartphone users (WhatsApp simplicity). Sees **ONLY** their assigned line items. Has only 3 buttons to press. Cannot view other karigars' orders or customer prices.
4. **Fabric In-charge (Future Role)**: Database role enum created to allow restricting stock inward/outward access to a dedicated storekeeper in Phase 2.

---

## 4. Step-by-Step Daily Business Operations Workflow

Follow this step-by-step workflow during standard business operations:

---

### Step A: Defining Master Data & Design BOM

Before taking orders, define your fabrics and design components:

1. **Stock Items**:
   - Go to **"Stock Items & Inventory"** tab.
   - Click **"+ Add New Stock Item"**.
   - Add your fabrics (e.g. *Cambric Cotton 60x60*, *Rayon Heavy 14KG*) with unit = `meter`.
   - Add your trims (e.g. *Cotton Crochet Lace*, *Fancy Buttons*) with unit = `meter` or `pcs`.
   - Enter your starting inventory balances.

2. **Design Master (Bill of Materials - BOM)**:
   - Go to **"Design Master (BOM)"** tab → Click **"+ Create New Design"**.
   - Enter Design Code (e.g., `DES-101 Anarkali Suit Set`).
   - Add Component #1 (`Kurti`):
     - Assigned Karigar: **Rashid**
     - Fabric: **Cambric Cotton 60x60** | Per-Piece Qty: `2.5` meters
     - Lace: **Cotton Crochet Lace** | Per-Piece Qty: `1.5` meters
     - Trims: `4 Fancy Wooden Buttons`
   - Click **"+ Add Item Component"** for Component #2 (`Bottom`):
     - Assigned Karigar: **Vibhor**
     - Fabric: **Rayon Heavy 14KG** | Per-Piece Qty: `2.0` meters
   - Click **"Save Design BOM"**.

---

### Step B: Receiving & Entering Orders

When a new order arrives from a party (via WhatsApp or field visit):

1. Go to **"Order Management & Kitting"** tab → Click **"+ Create New Order"**.
2. Select **Job Type**:
   - **Customer Order**: Select Party (e.g. *Jaipur Ethnic Boutique*) and Source (*WhatsApp* / *Field Visit*).
   - **Stock Production**: Choose this if manufacturing for your own store inventory (no party required).
3. Select **Design**: Choose `DES-101`. The software immediately shows an inline preview:
   - `Kurti → Rashid`
   - `Bottom → Vibhor`
4. Enter **Total Order Qty** (e.g. `100` pcs) and **Expected Delivery Date**.
5. Click **"Create Order & Auto-Split Line Items"**.

> 💡 **What Happens Automatically**: The software generates Order ID `ORD-2026-001` and instantly creates 2 separate line items — one for Rashid (100 Kurtis) and one for Vibhor (100 Bottoms).

---

### Step C: Issuing Fabric & Kitting to Karigars

When fabric is physically ready in the store room to hand over to a karigar:

1. On the Order Card under **Line Items**, find **Kurti (Rashid)**.
2. Click the blue **"Issue Fabric / Kitting"** button.
3. The Fabric Issue Modal opens and shows:
   - **Required for Full Order**: `250.0 m` (100 pcs × 2.5m)
   - **Available in Stock Pool**: `500.0 m`
   - **Issued So Far**: `0.0 m`
4. Enter **Meters to Issue**: Enter `250` (or `150` if issuing partially due to fabric availability).
5. The system automatically computes the **Expected Pieces**:
   $$\text{Expected Pieces} = \frac{250\text{m issued}}{2.5\text{m per piece}} = 100\text{ pcs}$$
6. Click **"Generate Issue Transaction & Kitting Checklist"**.
7. Under the **Kitting Checklist**, physically assemble the kit and tick off each item:
   - [x] Cambric Cotton 60x60 (250m)
   - [x] Cotton Crochet Lace (150m)
   - [x] 4 Fancy Wooden Buttons
8. Click **"Verify Complete Kitting & Enable Karigar Pickup"**.

> 🔒 **Kitting Gate**: The button remains disabled until every checklist item is checked off, ensuring laces or trims are never forgotten.

---

### Step D: Karigar Mobile Execution (3-Step Flow)

The karigar opens the app on their mobile phone and selects their name (e.g. **Karigar: Rashid**):

```
       ┌───────────────────────────────────────────────────────┐
       │                KARIGAR MOBILE WORKSPACE               │
       ├───────────────────────────────────────────────────────┤
       │  Kurti — ORD-2026-001                                 │
       │  Design: DES-101 (Anarkali Set)                       │
       │  Expected Output: 100 pcs                             │
       │                                                       │
       │  (1) [ Fabric Received ]  <-- Tap Step 1              │
       │  (2) [ Start Fabrication ] <-- Tap Step 2             │
       │       ↳ (Optional) [ Dyeing Sample Photo ]           │
       │  (3) [ Mark Packing Done ] <-- Tap Step 3             │
       └───────────────────────────────────────────────────────┘
```

1. **Step 1 (Fabric Received)**: Taps **"Mark Fabric Received"** when picking up the fabric bundle.
2. **Step 2 (Fabrication)**: Taps **"Start Fabrication"** when stitching begins.
   - *Optional Side Action*: If dyeing is required, Rashid can tap **"Dyeing Sample Ready"**, upload a photo URL, and notify the Owner for instant approval without blocking stitching.
3. **Step 3 (Packing Done)**: Taps **"Mark Packing Done & Reconciliation"**.
   - A mandatory popup opens: **"Leftover Fabric?"**
   - Rashid selects one of 3 options:
     - ⚪ *Fully Used (No leftover)*
     - ⚪ *Returning to Store* → Enters meters (e.g. `4.5` meters). The system automatically credits `4.5m` back to Stock Items inventory balance!
     - ⚪ *Keeping for Next Order* → Enters meters kept.
   - Taps **"Confirm & Complete Packing"**.

---

### Step E: Spot Quality Control (QC) & Dispatch

Once the karigar marks Packing Done, the coordinator handles final reception:

1. Go to **"QC & Dispatch"** tab.
2. Under **ORD-2026-001**, click **"Receive Pieces"** from Rashid: Enter `100` pcs received.
3. Click **"Spot QC"**:
   - Sample Pieces Checked: Enter `5` pcs
   - Result: Select **PASS**
   - Notes: Enter *"Stitching tension & border embroidery approved"*
4. Click **"Record Dispatch"**:
   - Pieces Dispatched: Enter `100` pcs
   - Delivery Partner: Enter `Porter Tempo` or `V-Trans Express`
5. The order status automatically updates to **Dispatched** and moves to completed orders!

---

### Step F: Owner Dashboard & Dual Delay Timers

The business owner opens the **"Owner Dashboard"** to view real-time factory health:

```
┌─────────────────────────────────────────────────────────────────────────┐
│                     EXECUTIVE PRODUCTION DASHBOARD                      │
├───────────────────┬─────────────────────────┬───────────────────────────┤
│ PENDING ORDERS: 4 │ IN FABRICATION & QC: 6  │ DELIVERED THIS MONTH: 48  │
└───────────────────┴─────────────────────────┴───────────────────────────┘

 🚨 URGENT ACTION ALERTS:
 • Procurement Overdue: Voile Printed Fabric (350m) expected from Surat Weavers on 2026-08-08
 • Partial Issue Pending: ORD-2026-003 (Kurti): 80.0m of Cambric Cotton still pending to issue

 ⏱️ DUAL DELAY TIMERS TRACKER:
 ┌──────────────┬──────────────────┬──────────────┬──────────────────────┐
 │ Order ID     │ Karigar          │ Order Age    │ Fabric-to-Karigar Age│
 ├──────────────┼──────────────────┼──────────────┼──────────────────────┤
 │ ORD-2026-002 │ Vibhor (Bottom)  │ 8 Days Old   │ ⏱️ 6 Days With Karigar│
 │ ORD-2026-004 │ Rashid (Kurti)   │ 12 Days Old  │ 🔴 9 Days With Karigar│
 └──────────────┴──────────────────┴──────────────┴──────────────────────┘
```

- **Dual Delay Timers**:
  - **Order Age**: Total days since the customer placed the order.
  - **Fabric-to-Karigar Age**: Total days since fabric was handed over to the artisan. Flags yellow if >4 days, red if >7 days so you know exactly who is causing delays.
- **Karigar Workload Distribution**: Displays active job load per artisan so you can assign new orders evenly.
- **Stock Production Pool Snapshot**: Displays finished pieces manufactured as general stock available for instant sale to new parties.

---

## 5. Deep Dive into Special Core Mechanics

### 1. Multi-Karigar Line Item Splitting
A single customer order (e.g. 100 sets of Design #101) automatically splits into independent line items based on Design Master BOM:
- Line Item 1: `Kurti` → Assigned to **Rashid**
- Line Item 2: `Bottom` → Assigned to **Vibhor**

Each line item has its own independent 3-step pipeline, fabric issue record, expected pieces count, and status badge.

---

### 2. Partial Fabric Issue & Cumulative Tracking
If an order requires 250m of fabric but you only have 150m in stock:
- Issue the 150m available.
- The system sets line item status to **Fabric Partially Issued**.
- Auto-calculates expected pieces for the partial batch: $150\text{m} \div 2.5\text{m} = 60\text{ expected pcs}$.
- The remaining 100m appears in the Owner Dashboard under **Partial Fabric Issue Pending**. When new fabric arrives from suppliers, you can issue the remaining 100m against the same line item!

---

### 3. Order Editing & Audit Trail Logging
If a party changes their design, quantity, or delivery date after creation:
- Click **"Edit Order"** on the order card.
- Make the changes and click **"Save Edits & Recalculate BOM"**.
- The system automatically recalculates fabric requirements and updates line items.
- If fabric was already issued under the old design, a warning flag alerts the coordinator: *"Fabric already issued under old design — review needed"*.
- Every change is permanently saved in the **Audit Trail History Log** (`order_edit_history`). Click **"Audit Trail"** anytime to see who changed what and when.

---

### 4. Order Cancellation → Stock Production Conversion
If a customer cancels an order after fabric has been cut or issued:
- Click **"Cancel & Convert to Stock"**.
- The Job Type switches from *Customer Order* to **Stock Production**.
- The party name is cleared, but the order continues through production normally.
- Finished pieces land in **Finished Goods Stock Inventory** for sale to future parties.
- The original party details are preserved in the edit log for accounting reference.

---

## 6. Frequently Asked Questions & Operations FAQ

#### Q1: How do I handle quantity variances when actual delivered pieces differ from ordered quantity?
**Answer**: In ethnic wear manufacturing, minor piece variances are normal. The software maintains separate fields for **Ordered Qty** vs **Cumulative Received Qty** vs **Dispatched Qty**. There are no rigid blocking validations on quantity mismatches, allowing smooth dispatch even if 98 pieces are delivered instead of 100.

#### Q2: What happens if leftover fabric is returned by a karigar?
**Answer**: When the karigar marks **Packing Done**, they must complete the leftover fabric prompt. If they select **"Returning to Store"** and enter `5 meters`, the software automatically credits `+5 meters` back into the `stock_items` current balance table.

#### Q3: Can a Karigar see customer prices or other karigars' orders?
**Answer**: No. When logged in as a Karigar, Row Level Security (RLS) policies restrict their view strictly to their own assigned line items. They cannot see party names, billing costs, or other artisans' workloads.

#### Q4: How do I add new fabrics or trims to the software?
**Answer**: Go to **Stock Items & Inventory** → Click **"+ Add New Stock Item"**. Enter the name and unit (meter or pcs). Once added, the fabric becomes immediately available in the Design Master dropdown for new BOM designs.

#### Q5: Can I run this software offline on a single factory laptop?
**Answer**: Yes! The backend includes a zero-config local database mode (`database.json`) that runs locally out of the box without needing internet or cloud credentials. When you are ready for multi-phone cloud sync across all karigars' smartphones, follow **[SUPABASE_SETUP_GUIDE.md](file:///c:/Users/Dell/Desktop/Projects/Manufacturing%20software/SUPABASE_SETUP_GUIDE.md)** to connect Supabase in 5 minutes!

---
*EthnicWear OS — Operating Guide for Business Owners & Factory Coordinators*
