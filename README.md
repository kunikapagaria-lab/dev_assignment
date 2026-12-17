# Check-ins · Monthly performance reviews

A small internal tool for monthly performance check-ins for a team of 20, built for the Crystal Group hiring assignment (Crystal People Lite). A manager scores people monthly (1–5) on Output Quality, Attendance and Teamwork with a written comment; employees see their history as a timeline. Gemini (free tier) helps the manager turn notes into reviews, spot team trends, and set measurable goals.

**Repo:** https://github.com/kunikapagaria-lab/dev_assignment · **Live:** https://devassignment-swart.vercel.app

## Demo logins
| Role | Username | Password |
|---|---|---|
| Manager | `manager` | `manager123` |
| Employee | `priya` (or any of the 20, see `lib/users.js`) | `welcome123` |

The login page also has one-click demo links.

## 60-second demo path
1. Click **Demo: Manager**. It opens on Arjun, who is unreviewed and has 3 notes waiting.
2. Click **Build from 3 notes** and look at the scores, the note behind each (**Why?**), the flags and the proposed goals. Edit anything, then **Submit review**.
3. Open **Radar**: heatmap by month (use the ‹ › arrows), then **Analyse** for AI insights on trends and who needs attention.
4. Optional: open Meera, type a few lines, and try **Improve** / **Make longer**.
5. Log out and click **Demo: Employee (Priya)** to see her profile, goals and score timeline.

## What it does
**Manager**
- **Reviews:** month headline with ‹ › navigation; team list with search and status dots; last month's review shown per person.
- **Three steps:** Notes (quick observations) → Review (scores and comment) → Goals (judge last month's, set next month's).
- **AI:** *Build from notes* proposes scores with the supporting note, a comment, flags and goals. *Improve* and *Make longer* work on a comment you wrote yourself. *Re-check* validates your edits.
- **Radar:** month selector, team heatmap with trend arrows, and AI insights on who needs attention and how you score.
- **Profile:** small summary of your activity.

**Employee:** a profile with the latest score, scores per dimension, active goals and an expandable timeline of reviews and goal results.

## AI in one paragraph
Notes → review → patterns → goals → goals checked next month. The model only *proposes*; the manager approves everything. Trends and counts are computed in code, not by the model; outputs are JSON-schema constrained and validated server-side. Details: [docs/TECHNICAL.md](docs/TECHNICAL.md) and [docs/NOTE.md](docs/NOTE.md).

## Run locally
Requires Node 20+.

1. **Supabase:** create a free project. In the SQL Editor run `supabase/schema.sql`, then `supabase/seed_demo.sql` for demo data (20 employees, 5 months, dates relative to today; it **clears** existing reviews, notes and goals first).
2. **Gemini key:** create a free key at https://aistudio.google.com/apikey
3. **Env:** copy `.env.example` to `.env.local` and fill it in:
   ```
   SUPABASE_URL=https://YOUR-PROJECT.supabase.co     # no trailing path
   SUPABASE_SERVICE_ROLE_KEY=...                     # service_role / secret key, server-side only
   GEMINI_API_KEY=...
   GEMINI_MODEL=gemini-3.5-flash-lite
   SESSION_SECRET=...                                # any long random string
   ```
   Generate a secret with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
4. `npm install && npm run dev` → http://localhost:3000

## Deploy (Vercel)
Import the repo, add the same five environment variables, deploy. No other setup is needed; all database access goes through the server.

## Project layout
```
app/                  pages and API routes (login, reviews, notes, ai/review, ai/radar)
app/manager/          Reviews, Notes, Review form, Radar, Profile
app/employee/         employee profile page
components/           Shell (top bar), score helpers
lib/                  users, session, supabase, gemini, radar signals, dates, goals
supabase/             schema.sql, seed_demo.sql
docs/                 technical document and note
```

## Security notes
The browser never talks to Supabase or Gemini; the service-role key and AI key are used only in server code. Row-level security is enabled with no policies, so the public anon key cannot access data. Users and passwords are hardcoded, as the brief allows, and are for demo only. Never commit `.env.local` (it is git-ignored).

## Known limitations
No automated tests, no rate limiting on AI routes, free-tier AI quotas, and prompts haven't been evaluated on a labelled set.
