# Results

What each check observed when it was run, and on which versions. A result is written here only after
the check has run. What the checks that don't exist yet are expected to show is in the
[README](../README.md#checks).

Every check is a test: `pnpm test` repeats all of them, and CI runs them on every push.

## C1 · The response to a write is lost

The CRM applied a write and its response was lost. What does a retry do?

### Without protection

- **Status:** observed on 2026-12-23.
- **Check:** [checks/langgraph/c1-retry.test.ts](../checks/langgraph/c1-retry.test.ts)
- **Expected:** two attempts, two stored changes.
- **Observed:** two attempts, two stored changes.

What the test does and what it sees:

1. A worker process starts the workflow. It drafts a change to a customer's discount and sends it to
   the CRM simulator. The simulator stores the change and drops the connection without answering. The
   write step fails, and the worker process dies with exit code 1.
2. The state that LangGraph saved holds the draft, names the write as the next step, and holds no
   answer from the CRM.
3. A second worker process resumes the run from that state. It executes the write step only; it does
   not draft again.
4. The simulator has received two write requests and holds two identical changes, numbered 1 and 2.
   The run finished normally and holds the answer to the second request.

A baseline in the same file runs the workflow with no failure: one attempt, one stored change.

Resuming and running the unfinished step again is what LangGraph is designed to do. The duplicate comes
from the receiving side: nothing in the second request tells the CRM that it repeats the first.

**Versions:** Node.js 24.24.0, @langchain/langgraph 1.8.1, @langchain/core 1.5.6,
@langchain/langgraph-checkpoint 1.2.3, @langchain/langgraph-checkpoint-sqlite 1.1.1, better-sqlite3
12.11.1 (SQLite 3.53.2). Run on macOS 26 (x64); CI runs the same test on Ubuntu 24.04.

**Limits:**

- One kind of failure: the response is lost, and the worker then dies on the unhandled error, after
  LangGraph has seen the step fail. A worker that is killed outright is not part of this check.
- One workflow engine, with its checkpoints in a SQLite file and `durability: 'sync'`.
- The workflow has two steps and no approval. The model is simulated: the draft is always the same.
- The CRM is the simulator: it keeps its state in memory, and the lost response is a local connection
  closed after the change is stored.

### With an operation key

Not implemented yet. Expected: two attempts, one stored change.
