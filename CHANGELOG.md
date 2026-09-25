# Changelog

All notable changes to this project are documented in this file.

## 1.0.1

### Fixed

- Removed an unused `execSync` import from `src/index.ts` (dead import, never
  called).
- `action.yml`'s description claimed the action is "Powered by
  @faizkhairi/loadtest-cli", but `package.json` has no dependency on that
  package and `src/index.ts` implements its own request loop and percentile
  calculation. Reworded to describe the action as standalone, using the
  same measurement approach as `@faizkhairi/loadtest-cli`.
- The repository's homepage URL pointed at a GitHub Marketplace listing
  (`https://github.com/marketplace/actions/loadtest-action`) that returns
  404 (never published). Cleared via `gh repo edit --homepage ""`.

### Added

- Extracted the percentile/stats calculation out of `src/index.ts` into a
  pure `src/stats.ts` module (`percentile()`, `computeLatencyStats()`), with
  unit tests (nearest-rank percentile on known arrays, empty input, single
  value).
- Added CI (`.github/workflows/ci.yml`): install, test, lint, build, and
  verify the committed `dist/` bundle matches a fresh build.

## 1.0.0 and earlier

No changelog was kept prior to 1.0.1. See git history for details.
