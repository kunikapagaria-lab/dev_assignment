# Technical Document: Check-ins (Crystal People Lite)

**Stack:** Next.js 16 (App Router) · Supabase Postgres · Google Gemini API (free tier, `gemini-3.5-flash-lite`, set by `GEMINI_MODEL`) · Vercel

**Architecture.** Browser → Next.js server (server components and route handlers) → Supabase and Gemini. The browser never calls Supabase or Gemini, so the service-role key and the AI key stay server-side and all authorization sits in one place.

**Data (Supabase).** `reviews`: one row per employee per month (`UNIQUE(employee_id, month)`), three scores constrained 1–5, comment, timestamps; resubmitting a month is an upsert. `notes`: dated manager observations. `goals`: title, measure, dimension, month set, month due, status (open/met/partly/missed), evidence. Row-level security is on with no policies, so the public anon key can read nothing; only the server's service-role key can.

**Auth.** Hardcoded users (1 manager, 20 employees) per the brief. Login sets an HttpOnly cookie signed with HMAC-SHA256, checked in constant time. Enforced on the server: employees read only their own reviews and goals; only the manager writes notes, reviews and goals or calls the AI routes.

**Screens.** *Manager:* month headline with ‹ › navigation, searchable team list with status dots, last month's review shown per person, then three steps (Notes → Review → Goals); a Radar page with a month selector, a team heatmap with month-on-month trend arrows and AI insights; a small profile. *Employee:* profile page with latest score, per-dimension scores, active goals and an expandable timeline that includes goal results.

**AI design.** One loop where each step feeds the next: notes → review → patterns → goals → goals checked next month.
1. **Notes → review** (`/api/ai/review`): from the month's dated notes, the last six reviews and goals due, it proposes scores with the supporting note shown per score, a comment, flags (consistency, language, coverage) and a verdict on last month's goals. **Trend flags are computed in code** (`lib/trend.js`), not by the model, so each one names its real comparison month. A dimension with no evidence defaults to 3 and is flagged rather than guessed. Further modes: *Improve* / *Make longer* on a comment the manager already wrote (works without notes), and *Re-check* on final edits.
2. **Team radar** (`/api/ai/radar`): trends, stalls and goal counts are computed in code (`lib/radar.js`); the model only prioritises and explains them, and comments on the manager's own scoring habits.
3. **Goals:** 1–3 measurable goals per review, judged at the next review.

**Guardrails.** The AI never saves anything; the manager approves every output. Responses use a JSON schema and are validated server-side (scores clamped 1–5, unknown ids dropped, goal count capped). AI output that would overwrite typed work appears as a proposal (Replace / Keep mine), and unsaved drafts survive switching person or month. Future months are rejected by the API and disabled in the UI. Core scoring works with no AI.

**Known limits.** Hardcoded plaintext credentials (by brief); no rate limiting or caching on AI routes; free-tier quotas; no automated tests; prompts not yet evaluated against a labelled set.
