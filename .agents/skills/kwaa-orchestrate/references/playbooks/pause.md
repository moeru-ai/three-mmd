# Pause

Stop cleanly so any agent can continue later, such as before the quota runs out or the machine goes offline.

1. Finish the current step or back it out. Leave no half-applied change.
2. Commit work in progress on its own branch, or record where the uncommitted work lives.
3. Stop or record running workers and processes.
4. Write the resume note where pickup will look: the ticket log, the loop's `state.md`, or `.scratch/<feature>/resume.md`. Include the goal, what is done with evidence, the next step, open decisions, and pointers to branches and logs.

Reply with the note's path and the next step.
