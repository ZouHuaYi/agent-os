# Repository Guidelines

## Project Structure & Module Organization
- Entry point: `index.ts`; compiled output goes to `dist/`.
- Core runtime lives in `src/` by domain: `core/`, `planning/`, `execution/`, `validation/`, `scoring/`, `memory/`, `skills/`, `tools/`, `models/`, `config/`, and `utils/`.
- Runtime state is persisted under `storage/` (for example `memory.json`, `tools.json`, `strategies.json`). Treat these as generated data, not source-of-truth design docs.
- Documentation is in `docs/` (`ARCHITECTURE.md`, `GIT_WORKFLOW.md`). Keep docs aligned with behavior changes.
- Integration/regression scripts live in `scripts/`.

## Build, Test, and Development Commands
- `npm run dev -- "<task>"`: run the agent directly from TypeScript with `tsx`.
- `npm run build`: compile TypeScript (`tsc -p tsconfig.json`) into `dist/`.
- `npm start -- "<task>"`: run compiled code from `dist/index.js`.
- `npm run test:skills`: run MCP skills regression checks.
- `npx tsx scripts/system_stage1_test.ts`: run broader stage/system checks used during development.

## Coding Style & Naming Conventions
- Language: TypeScript (`strict: true`, CommonJS, ES2022 target).
- Use 2-space indentation, semicolons, and double quotes to match existing files.
- Use `camelCase` for variables/functions, `PascalCase` for types/classes, and descriptive lower-camel file names (for example `stateCheckpoint.ts`).
- Place new modules in the matching domain folder; avoid cross-domain utilities unless truly shared.

## Testing Guidelines
- Prefer deterministic script-based tests in `scripts/` for runtime workflows.
- Name new tests by scope (for example `memory_regression_test.ts`, `planning_stage_test.ts`).
- Before opening a PR, run at least `npm run build` and `npm run test:skills`; include any additional script output relevant to your change.

## Commit & Pull Request Guidelines
- Follow Conventional Commits: `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`.
- Keep commits focused and buildable; examples in history include `feat: ...` and `refactor: ...`.
- Branch naming: `feature/<name>`, `fix/<name>`, `docs/<name>`.
- PRs should include: purpose, key module changes, test commands run, config/storage impact, and screenshots/log snippets when behavior is observable.

## Security & Configuration Tips
- Central config is `config.json`, loaded via `src/config/appConfig.ts`.
- Do not hardcode secrets; use env vars referenced by config fields like `apiKeyEnv`.
- If you change storage schema or execution flow, update `docs/ARCHITECTURE.md` in the same PR.
