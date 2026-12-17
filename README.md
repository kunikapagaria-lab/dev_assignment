# Check-ins · Monthly performance reviews

A small internal tool for monthly performance check-ins for a team of 20, built for the Crystal Group hiring assignment (Crystal People Lite). A manager scores people monthly (1–5) on Output Quality, Attendance and Teamwork with a written comment; employees see their history as a timeline. Gemini (free tier) helps the manager turn notes into reviews, spot team trends, and set measurable goals.

**Repo:** https://github.com/kunikapagaria-lab/dev_assignment · **Live:** https://devassignment-swart.vercel.app

## Demo logins
| Role | Username | Password |
|---|---|---|
| Manager | `manager` | `manager123` |
| Employee | `priya` (or any of the 20, see `lib/users.js`) | `welcome123` |

The login page also has one-click demo links. The demo is shared and editable, so numbers can differ from a reviewer's earlier visit; `supabase/seed_demo.sql` resets it.

## 60-second demo path
1. Click **Demo: Manager**. It opens on someone who is unreviewed and has notes waiting (Arjun).
2. Click **Build from notes**. Look at the proposed scores, **Why?** (it quotes the exact notes behind each score), the flags and the proposed goals. Edit anything, then **Submit review**; the form moves on to the next person who needs one.
3. Open **Radar**: heatmap by month (month picker, sortable), then **Analyse** for AI insights on trends and who needs attention.
4. Log out and click **Demo: Employee (Priya)** to see her profile, goals and score timeline.

## Screenshots
**Manager: a review built from notes.** Each proposed score can be opened with **Why?** to show the exact dated note behind it. Trend flags are calculated in code.

![Manager review built from notes, with Why? open on the Attendance score](docs/screenshots/manager-review.png)

**Radar and Ask Radar.** The heatmap by month, and a plain-language question answered from the saved data, with what was understood and who was left out.

![Radar with an Ask Radar answer to "Who improved most since September?"](docs/screenshots/radar.png)

**Employee: score timeline and goals.**

![Employee profile with score timeline and goals](docs/screenshots/employee.png)

## What it does
**Manager**
- **Reviews:** month picker (click the month to jump to any month); team list with filters (All / To do / Has notes), search and status dots; last month's review shown per person; unsaved drafts survive switching person or month (kept per user in the browser, expire after a week, cleared on logout).
- **Three steps:** Notes (quick observations, editable) → Review (scores and comment) → Goals (judge last month's, set next month's).
- **AI:** *Build from notes* proposes scores, a comment, flags and goals. A dimension the notes don't cover is left unset for you to score. *AI consistency check* compares your final scores and comment with the notes and past reviews. *Improve* and *Make detailed* are optional helpers on a comment you wrote.
- **Radar:** month selector, team heatmap with trend arrows, AI insights on who needs attention and how you score. If the AI is unavailable it falls back to a rules-based list.
- **Ask Radar:** type a question ("who improved most from September to December?") or click an example. The AI only works out which analysis you mean; the numbers are calculated from the saved data, with the month and coverage shown. Questions it can't answer factually (why, who to fire) are declined.

**Employee:** a profile with the latest score, scores per dimension, active goals (with area and due month) and an expandable timeline of reviews and goal results.

## AI in one paragraph
Notes → review → patterns → goals → goals checked next month. The model only *proposes*; the manager approves everything. Trends and counts are computed in code, not by the model. Notes are passed as data, not instructions; outputs are JSON-schema constrained and validated server-side. Details: [docs/TECHNICAL.md](docs/TECHNICAL.md) and [docs/NOTE.md](docs/NOTE.md).

## Run locally
Requires Node 20+.

1. **Supabase:** create a free project. In the SQL Editor run `supabase/schema.sql` (tables, grants and the `save_review` function), then `supabase/seed_demo.sql` for demo data (20 employees, 5 months, dates relative to today in India time; it **clears** existing reviews, notes and goals first).
2. **Gemini key:** create a free key at https://aistudio.google.com/apikey
3. **Env:** copy `.env.example` to `.env.local` and fill it in:
   ```
   SUPABASE_URL=https://YOUR-PROJECT.supabase.co     # no trailing path
   SUPABASE_SERVICE_ROLE_KEY=...                     # service_role / secret key, server-side only
   GEMINI_API_KEY=...
   GEMINI_MODEL=gemini-3.5-flash-lite
   SESSION_SECRET=...                                # long random string; required in production
   ```
   Generate a secret with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
4. `npm install && npm run dev` → http://localhost:3000
5. `npm test` runs the unit tests (Vitest); `npm run lint` runs ESLint.

## Deploy (Vercel)
Import the repo, add the same five environment variables, deploy. All database access goes through the server.

## Project layout
```
app/                  pages and API routes (login, reviews, notes, ai/review, ai/radar)
app/manager/          Reviews, Notes, Review form, Radar, Profile
app/employee/         employee profile page
components/           Shell (top bar), score helpers
lib/                  users, session, supabase, gemini, validation, trend and radar logic, dates, goals, rate limit
supabase/             schema.sql, seed_demo.sql
tests/                unit tests for the logic in lib/
docs/                 technical document (Markdown and one-page PDF), note, screenshots
```

## Security notes
The browser never talks to Supabase or Gemini; the service-role key and AI key are used only in server code. Row-level security is on with no policies, so the public anon key cannot access data. Sessions are signed, HttpOnly cookies that expire after 12 hours; in production, signing or checking a session without a real `SESSION_SECRET` is an error. Login and AI routes are rate limited, request bodies are validated (rejected, not silently truncated), and errors shown to users are generic. Users and passwords are hardcoded, as the brief allows, and are for demo only. Never commit `.env.local` (it is git-ignored).

## Known limitations
- Hardcoded plaintext demo credentials, by design of the brief.
- Rate limiting is in memory, per server instance.
- Employees live in code, not a table, so there are no foreign keys on `employee_id`.
- The app loads the whole dataset per request, which is fine for 20 people and would need paging at scale.
- Prompts are not yet evaluated on a labelled set; AI use is bound by free-tier quotas.
