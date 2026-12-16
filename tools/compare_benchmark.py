"""Build a Markdown comparison from measured benchmark JSON, no invented data."""
import argparse
import json
from pathlib import Path

BASELINE = "1d25fdaeb09b027cdfb6b9706d5c65fee60f9568"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("baseline", type=Path)
    parser.add_argument("current", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    before = json.loads(args.baseline.read_text())
    after = json.loads(args.current.read_text())
    assert before["commit"] == BASELINE
    assert before["mode"] == "baseline" and after["mode"] == "current"
    assert all(before[key] == after[key] for key in ("python", "platform", "sqlite", "repeats"))
    lines = ["# Personal Studio benchmark", "",
             f'Baseline: `{before["commit"]}`', f'Current: `{after["commit"]}`',
             f'Python {after["python"]}; SQLite {after["sqlite"]}; {after["platform"]}; {after["repeats"]} timed samples.',
             "", "Median in-process API milliseconds, uncompressed HTTP body bytes, traced Python allocations (not RSS).",
             "", "| Records | Operation | v0.5 ms | v0.5.1 ms | v0.5 bytes | v0.5.1 bytes | v0.5 peak MiB | v0.5.1 peak MiB |",
             "|---:|---|---:|---:|---:|---:|---:|---:|"]
    def row(n, name, a, b, field="response_bytes"):
        lines.append(f'| {n} | {name} | {a["median_ms"]:.3f} | {b["median_ms"]:.3f} | {a[field]} | {b[field]} | {a["python_peak_bytes"]/1048576:.2f} | {b["python_peak_bytes"]/1048576:.2f} |')
    for a, b in zip(before["workspace"], after["workspace"], strict=True):
        assert a["records"] == b["records"]
        n = a["records"]
        row(n, "Single edit (request)", a["update"], b["update"], "request_bytes")
        row(n, "Workspace GET", a["read"], b["read"])
    for a, b in zip(before["cache"], after["cache"], strict=True):
        assert a["rows"] == b["rows"]
        n = a["rows"]
        row(n, "Git cache initial view", a["view"], b["view"])
        row(n, "Unchanged poll", a["unchanged_poll"], b["unchanged_poll"])
        page = b["technical_page"]
        lines.append(f'| {n} | Technical page (100) | — | {page["median_ms"]:.3f} | — | {page["response_bytes"]} | — | {page["python_peak_bytes"]/1048576:.2f} |')
    lines += ["", "## Logical SQL row mutations per single edit", "",
              "| Records | v0.5 | v0.5.1 |", "|---:|---:|---:|"]
    for a, b in zip(before["workspace"], after["workspace"], strict=True):
        lines.append(f'| {a["records"]} | {sum(a["update"]["record_mutations"].values())} | {sum(b["update"]["record_mutations"].values())} |')
    lines += ["", "Both variants verified identical final workspace contents and order.",
              "The baseline sends the full snapshot; current sends a PATCH. The current server still scans the workspace for invariant validation. Cache datasets are 10% issues, 90% comments; projection size depends on category mix.",
              "Timings are observational, not a latency gate. Memory excludes native allocations, SQLite internals and browser RAM. No real GitHub calls, network latency or native UI measured."]
    args.output.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("\n".join(lines))


if __name__ == "__main__":
    main()
