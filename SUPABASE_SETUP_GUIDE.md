# ⚡ Supabase Setup & Deployment Guide
## EthnicWear OS — Cloud Migration & Operations Manual

This guide walks you step-by-step through setting up your free **Supabase** cloud database, running the migration scripts, configuring API credentials, setting up authentication, and deploying the software. No technical or developer background is required!

---

## 📍 Step 1: Create Your Free Supabase Project

1. Open your browser and go to: **[https://supabase.com](https://supabase.com)**
2. Click **"Start your project"** or **"Sign In"** (using GitHub, Google, or Email).
3. Click the green **"+ New Project"** button.
4. Fill in the project details:
   - **Name**: `EthnicWear-OS`
   - **Database Password**: Pick a strong password (and write it down!).
   - **Region**: Select **South Asia (Mumbai)** for lowest latency in India.
   - **Pricing Plan**: Select **Free Tier** ($0/month).
5. Click **"Create new project"**. *(Supabase will take ~1-2 minutes to spin up your cloud database).*

---

## 🔑 Step 2: Copy API Credentials into Your App

1. Once the project dashboard opens, look at the left sidebar menu and click **Project Settings** (the gear icon ⚙️ at the bottom).
2. Click on **API** in the settings menu.
3. You will see two key items under **Project API Keys**:
   - **Project URL** (looks like `https://abcdefghijklm.supabase.co`)
   - **anon public** key (a long string starting with `eyJhbGci...`)
4. On your computer, open the file `client/.env` (located inside the `client` folder of your project).
5. Paste your credentials into `client/.env`:
   ```env
   VITE_SUPABASE_URL=https://your-actual-project-id.supabase.co
   VITE_SUPABASE_ANON_KEY=your-actual-long-anon-key-here
   ```
6. Save the `.env` file.

---

## 🗄️ Step 3: Run Database SQL Migrations

Now we will create all 16 database tables, business logic functions, security policies, and initial seed data directly in your Supabase cloud database:

1. In the Supabase left menu, click **SQL Editor** (the `>_` terminal icon).
2. Click **"+ New Query"**.

### Migration 1: Create Database Tables
- Open the file `supabase/migrations/01_initial_schema.sql` on your computer.
- Copy all code from the file, paste it into the Supabase SQL Editor box, and click **"Run"** (or press `Ctrl+Enter`).
- *(You should see "Success. No rows returned")*.

### Migration 2: Enable Row Level Security (RLS Policies)
- Click **"+ New Query"**.
- Open `supabase/migrations/02_rls_policies.sql`.
- Copy all code, paste into the SQL Editor, and click **"Run"**.

### Migration 3: Add Business Logic Functions (RPCs)
- Click **"+ New Query"**.
- Open `supabase/migrations/03_business_logic_functions.sql`.
- Copy all code, paste into the SQL Editor, and click **"Run"**.

### Migration 4: Insert Seed Data
- Click **"+ New Query"**.
- Open `supabase/migrations/04_seed.sql`.
- Copy all code, paste into the SQL Editor, and click **"Run"**.

---

## 🖼️ Step 4: Create Public Storage Bucket (For Photos)

To allow uploading Design photos and Dyeing sample photos from karigars:

1. In the Supabase left menu, click **Storage** (the bucket icon 🪣).
2. Click **"New Bucket"**.
3. Bucket Name: `ethnicwear-assets`
4. Toggle **"Public Bucket"** to **ON** (so design images can be displayed).
5. Click **Save**.

---

## 🔐 Step 5: User Authentication Setup

1. In the Supabase left menu, click **Authentication** (the user icon 👤).
2. Under **Providers**:
   - Ensure **Email** is enabled (for Owner & Coordinator logins).
   - Ensure **Phone** is enabled (for Karigar SMS/OTP logins).
3. For local testing/demo, under **Phone Provider Settings**, add test phone numbers:
   - `+919876543212` with OTP `123456` (Vibhor)
   - `+919876543213` with OTP `123456` (Rashid)
   - `+919876543214` with OTP `123456` (Mirdul)

---

## 🔍 Step 6: Verify Your Cloud Database

1. In the Supabase left menu, click **Table Editor** (the grid icon 📊).
2. Click on tables like `stock_items`, `designs`, `karigars`, and `parties`.
3. You should see all pre-seeded inventory, karigars (Vibhor, Rashid, Mirdul), and sample designs loaded directly in your Supabase cloud database!

---

## 🚀 Step 7: Deploying Your Web Application (Free 1-Click Hosting)

You can host your app live on Vercel or Netlify so you and your team can access it from anywhere on mobile or desktop:

### Option A: Vercel (Recommended)
1. Push your project code to GitHub.
2. Go to **[https://vercel.com](https://vercel.com)** and sign in.
3. Click **"Add New"** → **"Project"** → Select your GitHub repository.
4. Set **Root Directory** to `client`.
5. Under **Environment Variables**, add:
   - `VITE_SUPABASE_URL` = your Supabase URL
   - `VITE_SUPABASE_ANON_KEY` = your Supabase Anon Key
6. Click **Deploy**. In under 1 minute, your app will be live at `https://your-app.vercel.app`!

---

## 📘 Next Step: Operating Your Software

For a comprehensive guide on all features and daily business operations (order entry, fabric issuance, karigar 3-step updates, dual delay timers, QC, dispatch), see:
👉 **[BUSINESS_OPERATIONS_GUIDE.md](file:///c:/Users/Dell/Desktop/Projects/Manufacturing%20software/BUSINESS_OPERATIONS_GUIDE.md)**
