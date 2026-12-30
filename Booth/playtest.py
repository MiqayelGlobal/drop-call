"""Read one Drop Call booth export from standard input. All processing stays local."""
import json
import sys


def fraction(yes: int, total: int) -> str:
    rate = f"{yes / total:.1%}" if total else "no data"
    return f"{yes} of {total} ({rate})"


def summarize(report: object) -> str:
    keys = ("runs", "seats", "shown", "answered", "hits", "drills", "recovered")
    if not isinstance(report, dict) or set(report) != {"format", *keys} or report["format"] != "drop-call/1":
        raise ValueError
    values = [report[key] for key in keys]
    if any(type(n) is not int or not 0 <= n <= 2**53 - 1 for n in values):
        raise ValueError
    runs, seats, shown, answered, hits, drills, recovered = values
    if not (runs <= seats <= 2 * runs and hits <= answered <= shown and recovered <= drills <= answered - hits):
        raise ValueError
    return "\n".join((
        f"Fresh active runs {runs} · Active seats {seats}",
        f"Crowd Calls answered     {fraction(answered, shown)}",
        f"Correct among answers    {fraction(hits, answered)}",
        f"Drills after misses      {fraction(drills, answered - hits)}",
        f"Correct on new start     {fraction(recovered, drills)}",
        "Repeated attempts count. These totals cannot identify people or demonstrate learning.",
    ))


if __name__ == "__main__":
    try:
        print(summarize(json.load(sys.stdin)))
    except ValueError:
        sys.exit("Invalid booth counts. Use one original Save counts file.")
