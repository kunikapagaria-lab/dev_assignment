**Try it in 60 seconds:** open the live link → **Demo: Manager** → **Build from notes** (open **Why?** to see the exact notes behind a score) → **Radar** → **Analyse** → log out → **Demo: Employee (Priya)**.

# Why I used AI this way

My first idea was an AI that rewrites comments and summarises an employee's history. I dropped it: a manager can rephrase their own words in seconds, and an employee can read four months of feedback unaided. I kept one test: **does the AI use data a person can't easily hold in their head, or remove work they do by hand?**

That led to one loop. Managers jot short notes through the month, so the review no longer depends on memory. At month-end the AI proposes scores, each tied to the exact notes behind it. If the notes say nothing about a dimension, it proposes nothing rather than guessing. It also flags contradictions with past reviews. Every review ends in 1–3 measurable goals, and the next review judges them. A team radar spots trends across 20 people and months that nobody scans by eye; the maths runs in code and the model only explains it.

The AI only proposes and the manager always decides. Notes are treated as data, never instructions, and the prompts exclude protected characteristics and approved leave.

# Built and checked
Input validation, rate limits and expiring sessions on the server; one transactional save for review plus goals; 59 unit tests on the scoring, trend, Radar, validation and session logic. On the Radar, code writes every finding with its month and the model only ranks them and suggests what to do, so it cannot misattribute a score.

# With more time
- Measure the AI: a labelled set of notes and reviews to check flag accuracy and tune prompts, and log how often managers accept proposals.
- Real authentication (Supabase Auth with per-user row-level security) and an employees table.
- Employee self-review before scoring, so the gap between self-view and manager-view guides the 1:1.
- Shared rate limiting and a scheduled weekly radar digest.
