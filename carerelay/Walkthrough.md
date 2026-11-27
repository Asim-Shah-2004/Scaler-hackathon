# CARE RELAY Walkthrough

## Test report

Run `make test` for the offline deterministic suite. The suite currently passes 113 tests, including domain, truth gate, action pipeline, routes, scenarios S1 through S10, security, and hygiene coverage.

## Coverage

The configured branch-coverage gate is 92 percent. Run `make test` after installing all development dependencies to produce the current report.

## Latency report

The backend reports latency from the `/v1/perf/report` endpoint in local-simulation mode. Stop-playback, first-audio, and transcript-to-card targets are measured by the benchmark suite with machine, concurrency, iterations, injected latency, and audio profile conditions.

## Validation status

The offline test suite and default local-simulation scenario runner are implemented. Live Groq contract tests remain key-gated and separate from offline results.
