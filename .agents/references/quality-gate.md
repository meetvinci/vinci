# Quality gate

Review the changed files and their callers against the rules in `CLAUDE.md`; `.agents/references/architecture.md` describes the layout and is not a rule (when it and the code disagree, say so and ask which one changes). Report a defect only when the code proves its effect.

## Checks

```sh
bun run check
bun run lint
bun run lint:dead
```

`check` and `lint` must finish without warnings or errors. `lint:dead` must exit cleanly; its remaining warnings are exported service types kept by the architecture convention. Run existing tests when affected: the hub's end-to-end suites (`bun run test` in `apps/hub`; how they run and what their fixture guarantees is in the team workspace reference, Design) and, for `apps/api`, `bun run lint:api` (Pint) and `bun run test:api` (Pest, described in `apps/api/README.md`). An empty test task is not coverage. Before adding tests, ask the user which kind the change needs.

## Review

- Domain naming and file placement follow nearby code and the lint preset.
- Services receive dependencies; handlers and service assembly stay thin.
- Validate external values at their boundary. Keep server secrets out of client code.
- Use shared typed errors and logs; preserve error causes and handle failures explicitly.
- Keep UI copy in i18n, and remove obsolete keys in every locale.
- Reuse existing helpers; avoid wrappers, unused exports, and speculative fallback paths.
- After a removal or rename, check exports, imports, schemas, configuration, generated output, and docs for old references.
- State what was verified and what remains unverified. A blocked required check makes the review incomplete.

## Protected enforcement

Oxlint, Fallow, TypeScript, Vitest, Turbo, CI, and package check scripts change only for an explicit user request. The rules that are not negotiable are the ones in `CLAUDE.md`: one owner per daemon, a daemon reaches only its own rows, secrets only through the credentials service, Pi owns conversation state. Keep existing rule severities. Suppressions, skipped tests, or reduced checks are not fixes.

Use `FAIL` for proven defects and convention violations; use `WARN` for optional improvements. Include the file, effect, and fix direction.
