---
name: formal
description: Prove that a property holds in every case in scope, not only the cases tests reach, with a model checker, a code verifier, a hardware formal tool, or a proof. Use when concurrency, retries, distributed state, state machines, protocols, parsers, unsafe code, or hardware logic need more than tests, when asked to prove an invariant, or when an existing formal check may have drifted from the code.
---

# Formal verification

A test checks the cases someone wrote. Formal verification checks every case in a stated scope: every order of steps in a model, every input up to a bound, or every input. Explain each result to the owner in plain words. They must be able to trust it and act on it without learning the verification language.

## When it earns its cost

Use it where a bug costs the most and tests reach the least:

- Steps that can happen in a bad order: concurrency, retries, crash and restart, distributed or networked state, game netcode, save systems.
- A state machine or protocol that must never reach a bad state or must always make progress.
- Code that must behave for every input: parsers, arithmetic overflow, memory safety, a data-structure invariant.
- Hardware logic: a bus protocol, a FIFO, a state machine in HDL.

Skip it for code whose behavior is shallow or that a good integration test already covers.

## Pick the tool from the question

| Question | Tool class | Examples |
| --- | --- | --- |
| Can events happen in a bad order? | Model checker over a small model of the design | TLA+ with TLC, Quint |
| Does this code behave for every input up to a bound? | Bounded model checker on the code | Kani (Rust), CBMC (C) |
| Does this code meet its contract for every input? | Deductive verifier | Dafny, Verus, Prusti, Frama-C, SPARK |
| Does this hardware design hold its properties? | HDL formal | SymbiYosys with SystemVerilog assertions |
| Must it hold at every size, beyond any bound? | Proof assistant | Lean, Coq, Isabelle |
| No verifier for this language? | Property-based testing or fuzzing on the real code | Hypothesis, fast-check, proptest |

Prefer a tool the project's developers can install and run. Tell the owner why you chose it.

## Create a check

Follow [create.md](references/create.md). The result is a project-local skill that lets the next agent check a change against the property with one command.

## Keep a check in sync

A formal check that passes on code that no longer exists is the dangerous case, because it looks like a proof. When covered code changed without a recheck, follow [maintain.md](references/maintain.md).

## Rules

- Every part of the model points to code a reviewer can open. One indivisible step in the code is one step in the model.
- Show each property failing on a deliberately broken variant. A check you have never seen fail proves nothing.
- When the code breaks the property, report the counterexample as steps in the code's own words. Never weaken the property or model until it passes. Change product code only when the owner asks.
- Say what is verified, under which bounds and assumptions, and what is left out.
- Draw a passing state model as a Mermaid state diagram when it helps the owner see the design.
