---
name: research
description: Investigate a question against primary sources and save the findings as a cited Markdown file. Use when a topic, library, standard, datasheet, competitor, or prior art needs researching before a decision, or when the evidence for a claim is thin.
---

# Research

Run research in a worker when you can, so the lead keeps working while it reads. Give the worker the question, the decision it informs, and where to save the result.

## Sources

- Prefer primary sources: official docs, source code, specs and standards, datasheets, papers, first-party APIs, changelogs, and the author's own posts or talks.
- Follow each claim back to the source that owns it. A secondary write-up is a lead, not evidence.
- When a source needs a browser, such as a dynamic page or a video, use a browser tool if one is installed. For a video, use its transcript or captions and cite the timestamp.
- Note each source's date and version. Prefer the newest authoritative one, and flag claims that may be stale.
- Look for disagreement between sources and report it instead of picking a side silently.

## Output

Write one Markdown file:

1. The question and the decision it informs.
2. The answer in a few sentences, labeled as confirmed, likely, or unknown.
3. Findings, each with a citation link.
4. Open questions and what would settle them.

Save it to `.scratch/research/<slug>.md`. Move it to where the repository keeps such notes, such as `docs/research/`, when the owner or the project wants it kept. Do not publish secrets or private data you came across.
