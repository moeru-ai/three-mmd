# Feature

You own the design. Workers write the code.

1. Trace the subsystem the feature touches.
2. Name the data shape and the structure that organizes it before any logic, such as a state machine, a typed model, or a table. When the shape crosses a module boundary, sketch it with the design skill first.
3. When the goal or a design choice is unclear, ask the owner every independent question at once, each with your recommended answer. Ask a question that depends on an answer in the next round. Settle what you can by prototype instead.
4. Split the work. Blocking steps run first. Disjoint paths run in parallel. Shared state is split or serialized. For more than a few units, write tickets with the kwaa-tickets skill.
5. Brief the workers. Each brief names the files, the data shape, the seams to test through, and the done check. Point workers that write tests to the testing skill.
6. Update the user-facing docs for any change a user can see, in the same change. Simplify with the ablation step in the design skill.
7. Verify with the kwaa-verify skill on the surface a user touches, then land small ordered commits through the project's workflow.

Reply with what you built, what you chose and why, the evidence, and the open decisions.
