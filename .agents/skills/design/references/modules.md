# Modules

## Glossary

- **Module**: anything with an interface and an implementation: a function, a class, a package, a firmware driver, a game system, a schematic sheet.
- **Interface**: everything a caller must know to use the module correctly, including invariants, ordering constraints, error modes, required configuration, and cost. More than the type signature.
- **Implementation**: the body behind the interface.
- **Depth**: the behavior a caller can use per unit of interface it must learn.
- **Seam**: the place where an interface lives, where behavior can change without editing that place. Choosing the seam is its own decision.
- **Adapter**: a concrete thing that fills a seam, such as a real driver or an in-memory fake.
- **Leverage**: what callers get from depth. One implementation serves many call sites and tests.
- **Locality**: what maintainers get from depth. A change, a bug, or a fact lives in one place.

## Principles

- **Depth is a property of the interface.** A deep module can contain small parts with internal seams, as long as callers do not see them.
- **The deletion test.** Imagine deleting the module. If complexity vanishes, it was a pass-through. If complexity reappears across many callers, it earned its place.
- **The interface is the test surface.** Callers and tests cross the same seam. Needing to test past the interface means the module has the wrong shape.
- **One adapter is a hypothetical seam. Two adapters make a real one.** Do not add a seam unless something actually varies across it.
- **Accept dependencies and return results.** Pass collaborators in and return values instead of mutating shared state, so the module is testable through its interface.
- **Deep module, not deep call chain.** A chain of thin layers scatters understanding. A deep module concentrates it.

## Dependencies when deepening

Classify each dependency of the module before choosing how to test through it:

| Kind | Example | Test with |
| --- | --- | --- |
| In-process | pure functions, in-memory structures | the real thing |
| Local and substitutable | a database or file system you can run locally | a real local instance |
| Remote but owned | your own service behind a network | a port and an in-memory adapter |
| Truly external | a third-party API, real hardware you cannot run in tests | a fake built from recordings or the contract |

Replace, do not layer. When the deeper module has tests through its interface, delete the old tests of the shallow parts it absorbed.
