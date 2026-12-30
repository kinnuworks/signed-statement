#!/usr/bin/env bash
# The checks that prove this project works: tests, typecheck, and the end-to-end script
# that walks the demo path in a real browser against the real API, recording a screen
# video of it. Exits non-zero when anything fails.
#
# Keep it fast enough to run often (a few minutes at most), stop any server it starts
# before it exits, and never make a check pass by skipping, weakening or special-casing it.
set -euo pipefail
cd "$(dirname "$0")"

# These cost nothing and run together.
npm run --silent typecheck & types=$!
npm test --silent & tests=$!
wait $types
wait $tests
./heavy.sh npm run --silent build

# The live path (paper, signed answer, name fixed, handed over, signed reply, deleted) uses about
# 6 paid credits a run, so it runs when asked: LIVE=1 ./check.sh, or BASE_URL=<site> LIVE=1 ./check.sh
if [ "${LIVE:-}" = 1 ]; then npm run --silent e2e; else echo "check.sh: live path not run (LIVE=1 runs it)"; fi

# Evidence labels: once evidence/EVAL_PLAN.md exists, the public text (README, submission text,
# video script) must label every evidence claim for its kind.
if [ -f evidence/EVAL_PLAN.md ] && [ -f evidence_lint.py ]; then
  python3 -I evidence_lint.py
fi

echo "check.sh: passed"
