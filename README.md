# AI Agents on Business Systems

> **Personal proof of concept.** Reproducible checks for AI agents that read from and write to an existing
> business system: facts with dates, an approval bound to a version, and a retry that does not duplicate
> the write. It is not client work and not a commercial product. See [Disclaimer](#disclaimer).

[![CI](https://github.com/vkorzavatykh/ai-agents-on-business-systems/actions/workflows/ci.yml/badge.svg)](https://github.com/vkorzavatykh/ai-agents-on-business-systems/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

## Status

**Started on 2026-12-23. The first half of check C1 is implemented.** After a lost response, a new
LangGraph worker resumes the workflow from its saved state and writes again, and the
[CRM simulator](#the-crm-simulator) ends up with the change stored twice. The other half of C1, the same
run with an operation key, comes next. C2, C6 and C7 are planned.

Whatever the table under [Checks](#checks) marks as planned is an expectation, not a measured result.
What has been observed is in [docs/results.md](docs/results.md), with the versions, the date, what was
expected, what was observed and the limits of the check.

## Overview

An agent that drafts text for a person to read is easy to put next to a CRM or an ERP. An agent that
writes to it changes the records the business invoices and reports from, and it meets the problems every
integration meets:

- the write was applied, the response was lost, and the workflow tries again;
- a manager approved a change, and the record changed before the write was sent;
- a fact was corrected later with an earlier effective date, so one date now has two honest answers;
- a query ran without an organisation selected.

None of these depends on how good the model is. Each check in this repository sets up one of these
situations with synthetic data and a simulated model, and asserts what ends up in the receiving system.

## Checks

The first release covers four checks.

| ID | Question | Expected observation | Status |
|----|----------|----------------------|--------|
| C1 | The write was applied and the response was lost. What does a retry do? | Without protection: two attempts, two records. With an operation key that the receiver remembers: two attempts, one record. | Without protection: [observed](docs/results.md). With a key: planned. |
| C2 | What exactly did the manager approve? | One external write when the approved version is still current and the approver still has the right. No write after a rejection, after the source changed before or after the approval, or after the right was revoked. | Planned |
| C6 | Which discount applied on 15 December? | Two answers for the same effective date: 10% as known on 16 December, and 15% once a correction recorded on 20 December is taken into account. Each answer keeps its source. | Planned |
| C7 | What does a query see without an organisation? | Under a restricted database role, each organisation reads only its own rows. With no organisation set, and when another organisation's row is requested directly, the result is empty. | Planned |

C1 is not a comparison of workflow engines. Resuming a workflow from its saved state does not by itself
show that the write was applied once, so the check counts the records in the receiving system and uses
one operation key for every attempt of the same logical operation.

The IDs have gaps because they follow a longer list. Checks C3–C5 and C8 (pause and resume, other
workflow engines, vector search with an organisation filter) may follow after the first release.

## Stack

In place:

- TypeScript 7 on Node.js 24. Node.js runs the `.ts` files directly and strips the types, so there is no
  build step, and `tsc` only checks.
- The Node.js test runner and `node:assert`, so the checks need no test framework.
- pnpm through Corepack, with every version pinned: Node.js in `.nvmrc`, pnpm in `package.json`,
  dependencies as exact versions with a lockfile, GitHub Actions by commit SHA.
- GitHub Actions for CI.
- A small CRM write simulator as the receiving system, built on `node:http`.
- LangGraph for the workflow checks, with its checkpoints in a SQLite file, so that a run survives the
  death of the worker process.

Planned, as the checks are written:

- PGlite, PostgreSQL running in-process, for the date and isolation checks.

The data is synthetic and the model's responses are simulated, so running the checks needs no API key, no
paid service and no cloud account.

## The CRM Simulator

The workflow checks write to a stand-in for a CRM, in [checks/crm-simulator](checks/crm-simulator). It is
a small HTTP server that a test starts on a local port.

- A worker stores a change with `POST /changes`; here a change is a new discount for a customer. The
  simulator numbers the changes in the order it applies them and answers with the stored change.
- It counts the write requests it received and the changes it applied separately.
- On demand it loses a response: it stores the change and then closes the connection without answering,
  so the caller cannot tell whether the write happened.
- What it stored does not depend on the worker. In one of its tests a worker process sends a change, gets
  no answer and dies; a second process sends the same change; the simulator then holds both.

The simulator applies every valid request it receives, so for now the two counts differ only when a
request is invalid. Recognising a repeated request by its operation key is the subject of check C1 and is
not implemented yet.

## Limitations

Known before any check is written:

- **Synthetic data, no real model.** The checks cover what happens around the model's output, not the
  quality of that output.
- **No server PostgreSQL.** The database checks run in PGlite. Their results are not carried over to a
  server configuration that was not tested.
- **No concurrent users.** Each check runs one scenario at a time.
- **Each recorded result has its own limits.** They are listed with the result in
  [docs/results.md](docs/results.md).
- **The simulator keeps its state in memory.** The state survives a restart of the worker, not a restart
  of the simulator. A lost response is a local connection closed after the change is stored; there is no
  real network between the worker and the simulator.

## Running It

Node.js comes from `.nvmrc` and pnpm from `package.json`, through Corepack:

```bash
nvm use                # the Node.js version in .nvmrc
corepack enable pnpm   # the pnpm version in package.json
pnpm install
pnpm verify            # what CI runs: format, typecheck, then the checks
```

`pnpm install` also sets up better-sqlite3, the native SQLite module behind the checkpoints: it downloads
a prebuilt binary, or compiles one when there is none for the platform.

`pnpm test` runs the tests alone: the checks, the CRM simulator's own tests, and a test that the runtime
is the pinned Node.js version, so that a recorded result can't come from a different one.

## Working on This Repository

The whole history is public, so secrets are checked before they reach a commit. After cloning, install
the hooks once:

```bash
pre-commit install
```

They run [gitleaks](https://github.com/gitleaks/gitleaks) and a few file hygiene checks on every commit.
The rules for changes are in [AGENTS.md](AGENTS.md).

## About the Author

By Volodymyr Korzavatykh, Senior Full-Stack Engineer at
[Frontward Solutions](https://frontward-solutions.com), as a Frontward Solutions proof of concept.

## Disclaimer

This repository is a personal proof of concept, built to study what happens when an AI agent writes to an
existing business system. It does not represent client work and it is not a commercial product. All data
in it is synthetic, and the model's responses are simulated.

## License

[MIT](LICENSE)
