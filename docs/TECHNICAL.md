# Technical Document: Check-ins (Crystal People Lite)

**Stack:** Next.js 16 (App Router, JavaScript) · Supabase Postgres · Google Gemini API (free tier, `gemini-3.5-flash-lite`, set by `GEMINI_MODEL`) · Vercel · Vitest

**Architecture.** Browser → Next.js server (server components and route handlers) → Supabase and Gemini. The browser never calls Supabase or Gemini, so the service-role key and AI key stay server-side and authorization sits in one place.

**Data.** `reviews`: one row per employee per month (`UNIQUE(employee_id, month)`), scores constrained 1–5. `notes`: dated manager observations. `goals`: title, measure, area, month set, month due, status (open/met/partly/missed), evidence. Row-level security is on with no policies, so the public anon key reads nothing. A review and its goals are saved by one Postgres function, `save_review()`, in a single transaction (the app falls back to sequential writes if the function isn't installed). Months are `YYYY-MM` in the UI and first-of-month dates in the database, all in one app timezone (Asia/Kolkata).

**Auth and hardening.** Hardcoded users (1 manager, 20 employees) per the brief. Login sets an HttpOnly cookie signed with HMAC-SHA256 that carries its own 12-hour expiry; in production a missing or placeholder `SESSION_SECRET` is an error, not a fallback. Employees read only their own data; only the manager writes or calls AI routes. Login and AI routes are rate limited. Input is validated and rejected, never silently truncated; error messages shown to users are generic and details go to server logs.

**Screens.** *Manager:* month picker (click the month to jump to any month), team list (filters, search, status dots), last review per person, then Notes → Review → Goals with drafts kept across switches; Radar with month selector, sortable heatmap and AI insights; small profile. *Employee:* profile with latest score, per-dimension scores, active goals and a timeline that includes goal results.

**AI design.** One loop: notes → review → patterns → goals → goals checked next month.
1. **Notes → review** (`/api/ai/review`): from the month's dated notes, recent reviews and due goals it proposes scores, a comment, flags and goal verdicts. Each score cites note ids; the server verifies them and the UI shows the exact stored note text. A dimension with no supporting notes comes back empty and the manager chooses it. Trend flags are computed in code (`lib/trend.js`) and name their real comparison months. *AI consistency check* re-checks final edits; *Improve / Make detailed* are optional helpers on a comment the manager wrote.
2. **Team radar** (`/api/ai/radar`): code computes every finding as of the selected month (declines, stalls, review gaps, goal outcomes) and writes it with the month each score belongs to (`lib/radar.js`). The model receives these as claims with ids, ranks them and suggests what to do; it never writes a fact, and unknown or repeated ids are dropped. If the model fails, the same claims are shown ranked by severity.
3. **Ask Radar** (`/api/ai/ask`): a question is turned into one of seven fixed analyses (rank by average or by one score, change between two months, attention, missed goals, not reviewed, one person's progress). The model sees only the question, never the data, and writes no answer; code validates the analysis and calculates the result from saved data, showing what was understood and the coverage. Example buttons skip the model entirely; unsupported or sensitive questions are declined.
4. **Goals:** 1–3 measurable goals per review, judged at the next review.

**Guardrails.** The AI never saves anything; the manager approves every output. Notes, drafts and history are passed as delimited data with an instruction to ignore instructions inside them; prompts exclude protected characteristics and approved leave and forbid inferring causes. Responses use a JSON schema and are validated server-side (scores clamped 1–5, unknown ids dropped, goals capped). AI output never overwrites typed work without a Replace / Keep mine choice. Future months are rejected by the API.

**Tests.** 76 unit tests cover dates (including the month boundary in India time), goal selection, trend flags, radar signals, Ask Radar analyses, validation, session signing and expiry, rate limiting and the save fallback.

**Known limits.** Plaintext demo credentials (by brief); in-memory rate limiting per instance; employees live in code with no foreign keys; whole dataset loaded per request (fine at 20 people); prompts not yet evaluated on a labelled set; free-tier AI quotas.
