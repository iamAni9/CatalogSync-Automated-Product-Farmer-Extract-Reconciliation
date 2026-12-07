# CatalogSync — Automated Product Catalogue & Farmer Extract Reconciliation

> **Live Application URL:** [`https://your-catalogsync-app-url.example.com`](https://your-catalogsync-app-url.example.com) *(Replace this dummy URL with your deployed application link)*

**CatalogSync** is an automated, deterministic (100% algorithmic, non-AI) spreadsheet reconciliation tool that updates an existing **Product Catalogue Excel/CSV** using delivery and pricing data from a **Farmer Extract Excel/CSV**.

![CatalogSync Main Dashboard](./docs/screenshots/dashboard-updated-products.png)

---

## Table of Contents

1. [Core Objective & Update Rules](#1-core-objective--update-rules)
2. [How the Intelligent Matching Engine Works (Zero AI / 100% Algorithmic)](#2-how-the-intelligent-matching-engine-works-zero-ai--100-algorithmic)
3. [Application Walkthrough & Screenshots](#3-application-walkthrough--screenshots)
4. [Data Inconsistencies & Edge Cases Handled](#4-data-inconsistencies--edge-cases-handled)
5. [How to Use the Application (Step-by-Step)](#5-how-to-use-the-application-step-by-step)
6. [Local Setup & Running Unit Tests](#6-local-setup--running-unit-tests)

---

## 1. Core Objective & Update Rules

Given two spreadsheet files—**Product Catalogue** (`Product Details XL.csv` / `.xlsx`) and **Farmer Delivery Extract** (`Farmer Extract XL.csv` / `.xlsx`)—the engine automatically matches products and applies three strict field updates to matched rows:

| Target Catalogue Column | Farmer Extract Source Column | Update Operation |
| :--- | :--- | :--- |
| **`price`** *(Sale Price)* | `Sale Price` | **Overwrite** existing value with Farmer Extract `Sale Price` |
| **`mrp_price`** *(MRP)* | `MRP` | **Overwrite** existing value with Farmer Extract `MRP` |
| **`stock`** *(Stock Quantity)* | `Delivered Qnty` *(or `Count of Pack`)* | **Add** `Delivered Quantity` to existing `stock` (`new_stock = existing_stock + delivered_qty`) |
| **All other 11 columns** | — | **100% Preserved** byte-for-byte without modification |

---

## 2. How the Intelligent Matching Engine Works (Zero AI / 100% Algorithmic)

All product matching and reconciliation logic lives in **`src/utils/reconciliationEngine.ts`**. It does **not** use LLMs or hardcoded product lookups, ensuring fast, deterministic, and repeatable results on any new spreadsheet files you upload.

### Stage 1: Tokenization, Parenthetical Separation & Boilerplate Stripping (`extractProductTokens`)
- Separates primary product identity tokens from parenthetical qualifiers such as `(For Curry)` or `(From Ooty)`.
- Strips trailing weight/count suffixes embedded in names (e.g., `Cauliflower, 1 pc` $\rightarrow$ `["cauliflower"]`).
- Removes non-distinguishing catalogue boilerplate tokens (`Natural`, `Organic`, `Fresh`, `Naturally Grown`, `Certified`, etc.).
- Splits slash and hyphen alias branches (`Palak / Spinach - Natural` $\rightarrow$ branch 1: `["palak"]`, branch 2: `["spinach"]`).

### Stage 2: Order-Independent Fuzzy & Bilingual Synonym Matching (`computeProductNameMatch`)
- **Word Sequence Invariance**: Evaluates token coverage using bidirectional F1 scoring so `"Banana Raw Curry"` matches `"Raw Banana (For Curry) - Natural"` at 100%.
- **Bilingual & Botanical Synonym Dictionary (`SYNONYM_GROUPS`)**: Maps common Indian farm produce equivalents across Hindi and English (`Palak` $\leftrightarrow$ `Spinach`, `Rose Apple` $\leftrightarrow$ `Panneer`, `Gobhi` $\leftrightarrow$ `Cauliflower`, `Pudina` $\leftrightarrow$ `Mint`, `Lauki` $\leftrightarrow$ `Bottle Gourd`, `Chukandar` $\leftrightarrow$ `Beetroot`, `Dhaniya` $\leftrightarrow$ `Coriander`, etc.).
- **Spelling Typo Tolerance (`levenshteinDistance`)**: Computes Levenshtein edit distance on tokens of length $\ge 4$ so spelling variations like `"Yelow Capsicm"` or `"Spinch"` still resolve to their target catalogue SKU.

### Stage 3: False-Positive Guards
- **Parenthetical-Only Trap Guard**: Prevents fresh produce from matching an unrelated product just because a token appears inside parentheses. For example, `Beetroot Ooty` is automatically blocked from matching `Snack Cucumber - Natural (From Ooty)` or `Kanji Traditional Drink (Beetroot)`.
- **Processed Product Category Guard**: Prevents raw farm produce from matching processed grocery items (`Drink`, `Pickle`, `Soap`, `Oil`, `Powder`, `Candy`).
- **Generic Modifier Penalty**: Prevents partial 1-of-2 token matches when only a generic modifier (`Green`, `Leaves`, `Apple`, `Raw`) matched while the primary distinguishing noun (`Lettuce`, `Mint`, `Rose` vs. `Water`) did not.

### Stage 4: Pack-Size Normalization & Multi-Variant Disambiguation (`parseCatalogueSize` & `parseFarmerPackSize`)
- Normalizes weights into grams across both English units (`0.25 kg` $\rightarrow$ `250 gm`, `1 kg` $\rightarrow$ `1000 gm`) and Hindi variant descriptors (`ढाई सौ ग्राम` $\rightarrow$ `250 gm`, `आधा किलो` $\rightarrow$ `500 gm`, `एक किलो` $\rightarrow$ `1000 gm`, `950 - 1050 gm` $\rightarrow$ `1000 gm`).
- **Automatic Variant Selection**: When a catalogue product has multiple child variants (such as `Yellow Capsicum` having both a `250 gm` SKU `#22014` and a `500 gm` SKU `#22015`), the engine uses the Farmer Extract `Pack Size` (`0.25 kg` = `250 gm`) to automatically disambiguate and update the `250 gm` variant (`ID: 0x4r`).
- **Ambiguous Match Flagging**: When multiple catalogue variants exist (`Rose Apple/Panneer` has `500 gm` @ ₹145 and `1 kg` @ ₹279) and **none** match the Farmer Extract pack size (`0.25 kg` = `250 gm`) or price point (₹45/₹50), the engine holds the update and flags the item under **Needs Review** for a one-click human decision.

---

## 3. Application Walkthrough & Screenshots

### A. Updated Products Dashboard
Displays the 4 high-confidence KPI cards at the top and a clear Before $\rightarrow$ After comparison table for `Sale Price`, `MRP`, and `Stock Quantity`.

![Updated Products Dashboard](./docs/screenshots/dashboard-updated-products.png)

### B. Multi-Variant & Ambiguous Match Review (`Needs Review`)
Flags products with variant pack-size or pricing conflicts so a non-technical user can either pick the desired store pack size with one click or skip the item as an unlisted variant.

![Ambiguous Match Review](./docs/screenshots/ambiguous-review.png)

### C. Unlisted & Additional Products Report (`Unlisted Items`)
Separately reports Farmer Extract products that do not exist in the store catalogue (`Cauliflower, 1 pc`, `Lettuce Green`, `Mint Leaves`, `Beetroot Ooty`) along with notes on any rejected false-positive overlaps and a standalone `.csv` export button.

![Unlisted Items Report](./docs/screenshots/unlisted-items.png)

### D. Reusable File Import & Name Matching Tester (`Import & Test`)
Allows users to upload any new `.xlsx` or `.csv` Product Catalogue and Farmer Extract files at any time, and provides an interactive test box to verify how product names with typos, synonyms, or inverted word order match against the loaded catalogue.

![Import and Test View](./docs/screenshots/import-and-test.png)

### E. Mobile & Small-Screen Responsive Layout
Adapts cleanly to phones (`375px–390px`) with a 2×2 KPI card grid, stacked mobile product cards, and a slide-over navigation drawer.

<p align="center">
  <img src="./docs/screenshots/mobile-responsive.png" alt="Mobile Responsive Layout" width="360" />
</p>

---

## 4. Data Inconsistencies & Edge Cases Handled

1. **Partial Delivery Shortfalls**: When `Ordered Quantity` differs from `Delivered Qnty` (e.g., `Palak` ordered `50` vs. delivered `45`; `Raw Banana` ordered `5` vs. delivered `4`), stock updates strictly use `Delivered Qnty` and log an audit note.
2. **Bulk Weight vs. Retail Pack Count**: When a farmer delivers in bulk weight (`2 kg` of `Yellow Capsicum` packed as `8` packs of `0.25 kg`), the UI provides a one-click toggle between **`+Delivered Qty`** (literal `+2`) and **`+Pack Count`** (pack-normalized `+8`).
3. **Malformed Catalogue IDs**: Preserves non-standard IDs such as `product_id: "0x4r"` on `Yellow Capsicum (250 gm)` without corrupting or dropping the row.
4. **Catalogue Integrity Anomalies**: Automatically detects and notes existing catalogue rows where `price > mrp_price` or where duplicate `item_code` values exist, without altering untouched records.

---

## 5. How to Use the Application (Step-by-Step)

1. **Review Automatic Updates**: Open the **Updated Products** view to inspect the Before $\rightarrow$ After changes for Sale Price, MRP, and Stock Quantity.
2. **Resolve Flagged Items**: Click the **Needs Review** KPI card (or sidebar link) to review any multi-variant items. Select the target pack size and click **Approve**, or click **Skip as Unlisted**.
3. **Inspect Unlisted Products**: Open **Unlisted Items** to view new farmer items that aren't in your catalogue yet, and click **Export Unlisted CSV** to download them separately.
4. **Upload New Files Anytime**: Click **Import Data** in the top header to upload new `.xlsx` or `.csv` files for either the Product Catalogue or the Farmer Extract.
5. **Download Updated Outputs**:
   - Click **Download Excel** in the top header to download the updated Product Catalogue as an `.xlsx` file with all 14 columns preserved.
   - Use the left sidebar to download the **Updated Product CSV (`.csv`)**, **Unlisted Items Report (`.csv`)**, or the **Full 4-Sheet Audit Workbook (`.xlsx`)**.

---

## 6. Local Setup & Running Unit Tests

```bash
# 1. Install dependencies
npm install

# 2. Run the automated Node unit test suite (verifies matching, disambiguation & field preservation)
npx tsx --test src/utils/reconciliationEngine.test.ts

# 3. Start the development server on http://localhost:3000
npm run dev

# 4. Build for production
npm run build
```
