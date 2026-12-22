#!/usr/bin/env bash
# Slow mode: runs the web and server tests several times with late answers (web: stubbed fetch,
# server: the database), no retries, and names every test that failed in at least one run. A test
# that fails in only some runs is flaky: it has a race that a slow machine (a CI runner) hits now and
# then. Not a per-PR check: run it now and then, after a workflow on main failed although the tests
# passed locally, and in the release preparation.
#
#   tools/slow-mode.sh [web|server|all]       (default all)
#
# Settings (all optional):
#   SLOW_REPEAT=3            runs of each suite
#   SLOW_WORKERS=2           vitest workers / test JVMs side by side
#   SLOW_NET_MS=150          web: a stubbed fetch answers 0-150 ms late
#   SLOW_DB_STATEMENT_MS=3   server: each SQL statement answers 0-3 ms late
#   SLOW_DB_COMMIT_MS=25     server: each commit answers 0-25 ms late
#   SLOW_SEED=<n>            the same delays (and web file order) again; printed for each run
#
# One test many times: in web/, `pnpm test:slow --repeats 10 -t "name" path/to/file.test.tsx`
# (an option of vitest); in server/, `./gradlew slowTest --tests '*SomeTest'` in a loop.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
what="${1:-all}"
repeat="${SLOW_REPEAT:-3}"
out="$(mktemp -d "${TMPDIR:-/tmp}/slow-mode.XXXXXX")"
echo "slow mode: $repeat run(s) of $what; results in $out"

seed_for_run() {
  if [[ -n "${SLOW_SEED:-}" ]]; then echo "$SLOW_SEED"; else echo $((RANDOM * 32768 + RANDOM)); fi
}

if [[ "$what" == web || "$what" == all ]]; then
  for run in $(seq 1 "$repeat"); do
    seed="$(seed_for_run)"
    echo "web run $run, seed $seed"
    (cd "$root/web" && SLOW_SEED="$seed" pnpm exec vitest run --config vitest.slow.config.ts \
      --sequence.seed="$seed" --reporter=dot --reporter=json --outputFile.json="$out/web-$run.json") \
      || true
  done
fi

if [[ "$what" == server || "$what" == all ]]; then
  export TESTCONTAINERS_RYUK_DISABLED="${TESTCONTAINERS_RYUK_DISABLED:-true}"
  for run in $(seq 1 "$repeat"); do
    seed="$(seed_for_run)"
    echo "server run $run, seed $seed"
    # no results of an earlier run may stand in for a run that never started
    rm -rf "$root/server/build/test-results/slowTest"
    (cd "$root/server" && SLOW_SEED="$seed" ./gradlew slowTest --console=plain -q) || true
    mkdir -p "$out/server-$run"
    cp "$root"/server/build/test-results/slowTest/*.xml "$out/server-$run/" 2>/dev/null || true
  done
fi

python3 - "$out" "$repeat" "$what" <<'PY'
import glob, json, os, sys
import xml.etree.ElementTree as ET
out, repeat, what = sys.argv[1], int(sys.argv[2]), sys.argv[3]
failed, ran = {}, {}
# a run that never started (no Docker, a compile error, a crash) has no results: not a clean run
missing = []
for run in range(1, repeat + 1):
    if what in ("web", "all") and not os.path.exists(os.path.join(out, f"web-{run}.json")):
        missing.append(f"web run {run}")
    if what in ("server", "all") and not glob.glob(os.path.join(out, f"server-{run}", "*.xml")):
        missing.append(f"server run {run}")
for path in sorted(glob.glob(os.path.join(out, "web-*.json"))):
    report = json.load(open(path))
    for result in report.get("testResults", []):
        name = os.path.relpath(result["name"])
        for test in result.get("assertionResults", []):
            key = f"web  {name} > {test['fullName']}"
            ran[key] = ran.get(key, 0) + 1
            if test["status"] == "failed":
                failed[key] = failed.get(key, 0) + 1
for folder in sorted(glob.glob(os.path.join(out, "server-*"))):
    for path in glob.glob(os.path.join(folder, "*.xml")):
        for case in ET.parse(path).getroot().iter("testcase"):
            key = f"server  {case.get('classname')} > {case.get('name')}"
            ran[key] = ran.get(key, 0) + 1
            if case.find("failure") is not None or case.find("error") is not None:
                failed[key] = failed.get(key, 0) + 1
print(f"\nslow mode: {len(ran)} tests, {repeat} run(s) each")
for name in missing:
    print(f"NO RESULTS: {name} did not run (see its output above)")
if not failed and not missing:
    print("no test failed")
for key, count in sorted(failed.items()):
    kind = "fails every run (broken by slow mode, or a real bug)" if count == ran[key] else "FLAKY"
    print(f"{count}/{ran[key]} failed  {kind}: {key}")
sys.exit(1 if failed or missing else 0)
PY
