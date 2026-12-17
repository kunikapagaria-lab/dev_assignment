# Why I used AI this way

My first idea was an AI that rewrites comments and summarises an employee's history. I dropped it: a manager can rephrase their own words in seconds, and an employee can read four months of feedback unaided. I kept one test: **does the AI use data a person can't easily hold in their head, or remove work they do by hand?**

That led to one loop. Managers jot short notes through the month, so the review no longer depends on memory. At month-end the AI proposes scores, each tied to the note behind it, and flags gaps or contradictions with past reviews. Every review ends in 1–3 measurable goals, and the next review judges them. A team radar spots trends across 20 people and months that nobody scans by eye; the maths runs in code and the model only explains it. If a manager writes no notes, they can still ask the AI to improve or lengthen their own comment.

The AI only proposes and the manager always decides.

**Try it in 60 seconds:** Demo: Manager → Arjun → Build from notes → Radar → Analyse → then Demo: Employee (Priya).

# With more time
- Measure the AI: a labelled set of notes and reviews to check flag accuracy and tune prompts.
- Real authentication (Supabase Auth with per-user row-level security) and automated tests.
- Employee self-review before scoring, so the gap between self-view and manager-view guides the 1:1.
- Rate limits and caching on AI calls, and a scheduled weekly radar digest.
