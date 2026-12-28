# Pakistan Grocery and Supermarket Management System

Point of sale, inventory, khata (customer credit), suppliers, purchases,
returns, branch transfers, promotions and owner reports for grocery stores
in Pakistan. Built with Next.js, Supabase and Tailwind CSS. The POS keeps
working offline and syncs queued sales when the connection returns.

## Requirements

- Node.js 20 or newer
- npm
- A Supabase project (apply `supabase/migrations` in filename order)

## Local setup

1. Copy the environment template:

   ```powers
   Copy-Item .env.example .env.local
   ```

2. Add Supabase project values to `.env.local` when available.
   Set `NEXT_PUBLIC_SITE_URL` to the local or deployed application URL.
3. Install and run:

   ```powers
   npm install
   npm run dev
   ```

4. Open `http://localhost:3000`.

The status page is available at `http://localhost:3000/health`.

## Available checks

```powers
npm run lint
npm run typecheck
npm run build
npm test
```

## Demo and operations

- Demo setup: `docs/demo.md`
- Backup and restore: `docs/restore-runbook.md`
- Go-live gates: `docs/go-live-checklist.md`

## Environment rules

- `.env.local` is ignored by Git.
- `.env.example` contains variable names only.
- Public `NEXT_PUBLIC_*` values are browser-safe.
- Never place a Supabase service-role key in browser code or this repository.
