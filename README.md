# Guild Ledger

A RAN Online guild attendance and salary management application.

## Development

Requirements:

- Node.js 20+
- npm

Install dependencies:

```sh
npm install
```

Create `.env.local` from `.env.example`. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for your Supabase project, then start the app:

```sh
npm run dev
```

The development server is available at `http://localhost:3000` by default. The app requires a Supabase project with the database schema and Discord authentication configured; the Docker Compose service below starts PostgreSQL only, not the Supabase API or Auth services.

Run lint and type checks with:

```sh
npm run lint
npx tsc --noEmit
```

## Database

Database changes are maintained in `supabase/migrations/`. To apply pending migrations to a linked Supabase project, authenticate and link the project with the Supabase CLI, then run:

```sh
npm run supabase:login
npx supabase link --project-ref YOUR_PROJECT_REF
npm run supabase:push
```

Migrations use Supabase Auth database objects and policies. The optional Compose PostgreSQL service is for standalone database work; by itself, it is not sufficient to run the application or apply the Supabase schema.

Discord OAuth setup:

1. Create a Discord application and enable an OAuth2 redirect to `https://YOUR-PROJECT.supabase.co/auth/v1/callback`.
2. In Supabase Dashboard, open Authentication → Providers → Discord.
3. Enable Discord and enter the Discord Client ID and Client Secret.
4. In Authentication → URL Configuration, add `http://localhost:3000/auth/callback` and the deployed app callback URL.

## Core Model

- Guild and app-wide timezone settings
- Guild names must be unique regardless of capitalization or surrounding spaces
- Recurring war schedules and CW/TW war sessions with start and end times
- Attendance records with saved role and salary snapshots; re-importing a session preserves saved salary amounts while allowing attendance and role details to be updated
- Guild roles, role-based CW/TW win/loss salaries, and member salary payments
- Unpaid earned salary is calculated from saved attendance amounts minus recorded payments; changing a role or its salary affects future attendance, not past earnings
- Guild settings are validated and saved atomically; attendance import is blocked if its member, role, or salary lookups fail
- Dashboard salary and session totals are aggregated in the database rather than loading the full attendance and payment history into the application
- Member list search and role/status filters apply automatically; member, war, attendance, upcoming schedule, payment history, role-user, invitation, and log lists are paginated
- Owner, admin, and read-only guild membership
- Owner/admins can create seven-day invitation links for admins or read-only users from Guild Roles; invitations can be cancelled before acceptance
- Users who belong to multiple guilds can switch the active guild from the navigation menu
- Admins can manage guild records and settings; read-only users can view guild data but cannot create or change guild records
- Guild members can review append-only administrative change logs from the Logs page
- Discord-only account authentication
