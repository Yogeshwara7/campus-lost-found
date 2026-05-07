# Campus Lost & Found Portal

A web platform for students to report lost or found items and connect with their owners.

## Demo Credentials
| Role    | Email            | Password    |
|---------|------------------|-------------|
| Admin   | admin@gmail.com   | Admin@123   |

---

## Run Locally

### 1. Clone the repo
```bash
git clone <your-repo-url>
cd campus-lost-found
```

### 2. Install dependencies
```bash
npm install
```

### 3. Set up Supabase
- Create a free account at [supabase.com](https://supabase.com)
- Create a new project
- Go to **SQL Editor** → paste and run `setup.sql`
- Go to **Storage** → New bucket → name: `item-images` → enable Public → Create
- Go to **Settings → API** → copy your Project URL, anon key, and service role key
- **Important:** Disable email confirmation - see `SUPABASE_CONFIG.md` for instructions
- **(Optional)** Set up Google OAuth - see `SUPABASE_CONFIG.md` for detailed instructions

### 4. Add your Supabase keys
Copy `.env.example` to `.env` and update with your Supabase credentials:
```bash
copy .env.example .env
```

Then edit `.env` with your actual keys:
```
PORT=3002
SUPABASE_URL=your_project_url
SUPABASE_ANON_KEY=your_anon_key
SUPABASE_SERVICE_KEY=your_service_role_key
```

### 5. Start the app
```bash
npm start
```
Open [http://localhost:3002](http://localhost:3002)

---

