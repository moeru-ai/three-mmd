# Driver skill

Every serious project needs a scripted way to drive the real thing and capture proof: a running app, a game build, a CLI, a service, firmware on a board or in an emulator, or a circuit in a simulator. When the project has none, generate one as a project-local skill, such as `drive-<project>/SKILL.md`, in the directory where the project commits its own skills. When that directory is gitignored, as `.agents/skills/` often is, use a tracked one and point to it from `AGENTS.md`. Write it for an agent that reads it cold in the middle of a task.

## 1. Learn the project, not the owner

Answer these from the repository. Ask the owner only what you cannot observe.

- **Surface**: what a user or operator actually touches. Pick the primary one and note the rest.
- **Run**: the project's own command to start it, with ports, environment, seed data, and hardware connections.
- **Drive**: existing harnesses first, such as e2e specs, replays, simulators, scripted inputs, serial commands, or test fixtures. Only then a generic recipe: a browser driver, a terminal session, HTTP calls, an emulator, or a bench instrument script.
- **Observe**: screenshots, frames, terminal transcripts, responses, logs, exit codes, saved state, or measurements.
- **Isolate**: whether two instances can run side by side. If not, the skill says so.

Fix or report a broken checkout before generating anything.

## 2. Generate the skill

The frontmatter names the project and the surface, and says when to use it. The body has these sections, with real commands and no placeholders:

- **Launch**: how to start it from a clean state, how to tell it is ready to use, and how to stop it.
- **Doctor**: one read-only check that the instance is worth driving.
- **Drive**: the recipe with real selectors, commands, or inputs from this project. Prefer stable handles over coordinates.
- **Evidence**: what to capture and where it goes. Exercise the real path, not test-only shortcuts. Check side effects as well as what is visible. Verify what a dry-run mode actually skips by observing it.
- **Cleanup**: stop only what the run started, never by process name. Cleanup keeps the evidence.

Add a `features/` map with one file per user-facing feature: what it is, how to reach it, how to drive it, and the end state that proves it works. Start with the top three to five.

## 3. Prove it

Run the generated skill end to end once: launch, doctor, drive one feature, capture evidence, and clean up. Confirm the evidence survives cleanup. A driver that was never run is a draft.

## Keep it honest

When a feature changes, update its map file in the same change. Every so often, drive every mapped feature once and fix the steps that no longer work.
