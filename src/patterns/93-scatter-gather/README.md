# 93. Scatter Gather

- **Category:** distributed systems
- **Status:** new native source prototype; Java/GraalVM and LLVM compilation/execution **not yet verified** for this revision.

## Intent

Collect worker responses from a fan-out request up to a deadline, counting each worker at most once.

## Primary correctness property

Late, invalid, and duplicate responses do not change the aggregate; arrivals need not be ordered.

## Evidence / acceptance

Run the source using the [pattern runner](../run_examples.py) with a real pinned AttoLang compiler and runtime, first on Java/GraalVM then on LLVM where supported. Require exact `PASS:93\n` and zero exit status; also test expected compiler rejections where ownership or concurrency applies. Passing this oracle alone does **not** establish full real-world safety.

[Native `example.atto`](example.atto) · [`expected.stdout`](expected.stdout) · [runner instructions](../EXECUTING.md)

## Limitations and next validation

Responses are injected sequentially. No futures, cancellation, network fan-out, physical timer, partial-failure policy, or single-flight actor synchronization is exercised.

Before claiming production correctness: run against pinned Java and LLVM compiler commits, add adverse inputs, assert failures against mutation/duplicate/reordering histories, and use integration or concurrency checks appropriate to the pattern.
