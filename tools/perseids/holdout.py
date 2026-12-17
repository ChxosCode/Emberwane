"""Stream the pinned validation cohort to the TypeScript solver on demand."""
import argparse
import json
import sys
from pathlib import Path

from flights import DOCS, read_archive, sources


def cohort(directory):
    files = json.loads((DOCS / "flight-sources.json").read_text(encoding="utf-8"))["files"]
    validation = [item for item in files if item["role"] == "validation"]
    if (len(validation) != 1 or validation[0]["year"] != 2025
            or validation[0]["file"] != "traj_summary_monthly_202508.txt"
            or any(item["sha256"] == validation[0]["sha256"] for item in sources())):
        raise ValueError("Expected a single independent August 2025 archive")
    rows, rejected = read_archive(directory, validation[0])
    # Only the five target measurements and the inputs required for matching.
    return {"source": validation[0], "rejected": rejected, "rows": [r[:9] for r in rows]}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    try:
        json.dump(cohort(parser.parse_args().directory), sys.stdout, allow_nan=False, separators=(",", ":"))
    except (OSError, ValueError, KeyError, TypeError) as error:
        parser.error(str(error))
