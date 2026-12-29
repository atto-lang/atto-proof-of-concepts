# 92. Transactional Inbox

- **Category:** distributed systems
- **Status:** new native source prototype; Java/GraalVM and LLVM compilation/execution **not yet verified** for this revision.

## Intent

Apply an incoming message only if the inbox record and domain update commit together.

## Primary correctness property

A rolled-back message can be retried, but a committed message ID cannot be applied again.

## Evidence / acceptance

Run the source using the [pattern runner](../run_examples.py) with a real pinned AttoLang compiler and runtime, first on Java/GraalVM then on LLVM where supported. Require exact `PASS:92\n` and zero exit status; also test expected compiler rejections where ownership or concurrency applies. Passing this oracle alone does **not** establish full real-world safety.

[Native `example.atto`](example.atto) · [`expected.stdout`](expected.stdout) · [runner instructions](../EXECUTING.md)

## Limitations and next validation

The commit decision is injected, not a real database transaction. Implement durable inbox rows, unique indexes, same-transaction domain writes and concurrency/rollback fault injection before relying on exactly-once effects.

Before claiming production correctness: run against pinned Java and LLVM compiler commits, add adverse inputs, assert failures against mutation/duplicate/reordering histories, and use integration or concurrency checks appropriate to the pattern.
