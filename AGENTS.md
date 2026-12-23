# Working Rules

Rules for anyone changing this repository, including AI coding agents.

## Rules

- This is a **public** personal proof of concept, and its whole history is public. Never commit secrets,
  real email addresses, account IDs or `.env` files. The pre-commit hook runs gitleaks; never bypass it
  with `--no-verify`.
- **No client material.** No client or company names, domains, data, screenshots or code, even
  anonymised. All data is synthetic, and the model's responses are simulated.
- **A claim needs a check that was run.** The README and `docs/results.md` state only what a check in
  this repository asserts. Until a check has been run, its result is described as expected, not as
  observed. A recorded result carries the versions, the date, the expectation, the observation and the
  limits of the check.
- **Pin everything:** exact dependency versions plus the lockfile (`pnpm add` writes exact versions),
  Node.js in `.nvmrc`, pnpm in `package.json#packageManager`, GitHub Actions by full commit SHA with the
  version in a comment, pre-commit hooks by commit SHA.
- **TypeScript runs without a build.** Node.js strips the types, so use only erasable syntax (no enums,
  namespaces or parameter properties) and write relative imports with the `.ts` extension. `tsc` only
  checks.
- **Tests** use the Node.js test runner (`node:test`) and `node:assert/strict`, in `*.test.ts` files
  under `checks/`. Await every assertion that returns a promise. A test that backs a check carries the
  check's ID in its name (`C1 …`).
- Documentation changes with the code: when a command or a behaviour changes, update the README in the
  same commit.

## Commits

- One finished step per commit, with a conventional prefix: `docs:`, `chore:`, `ci:`, `test:`, `feat:`
  or `fix:`.
- The commit identity is set in this repository's Git configuration; don't change it.

## Checks before every commit

```bash
nvm use        # Node.js version from .nvmrc
pnpm verify    # what CI runs: format, typecheck, then the checks
actionlint     # when a workflow changed
```

The pre-commit hook (gitleaks and file hygiene) runs on every commit. After a fresh clone, run
`pre-commit install` once.
