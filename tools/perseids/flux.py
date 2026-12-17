"""Read published GMN annual flux CSVs. No simulator or network dependency."""
import csv
import hashlib
import json
import math
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Tuple


@dataclass(frozen=True)
class FluxTable:
    shower: str
    mass_limit_kg: float
    mass_index: float
    population_index: float
    confidence_percent: float
    diurnal: bool
    # TAP-weighted longitude, flux and its lower/upper limits per km² per hour.
    samples: Tuple[Tuple[float, float, float, float], ...]


def number(value):
    value = float(value)
    if not math.isfinite(value):
        raise ValueError("non-finite measurement")
    return value


def read_flux(lines, shower):
    """Use the named standard flux and its adjacent pair of CI columns.

    GMN repeats 'Flux CI low/high' for a second, different magnitude limit.
    From 2022 onward there is also a 'no diurnal corr' series.
    """
    meta = {}
    columns = None
    samples = []
    previous_start = -math.inf
    boundary = False
    for line_no, line in enumerate(lines, 1):
        line = line.strip()
        if not line:
            continue
        if line.startswith("#"):
            comment = line[1:].strip()
            if "=" in comment:
                key, value = (x.strip() for x in comment.split("=", 1))
                if key in meta:
                    raise ValueError("duplicate field " + key)
                meta[key] = value
            if "Sol bin start" in comment:
                if columns is not None:
                    raise ValueError("multiple CSV headers")
                columns = [x.strip() for x in next(csv.reader([comment]))]

                def find(label):
                    if columns.count(label) != 1:
                        raise ValueError("missing or ambiguous column " + label)
                    return columns.index(label)

                start = find("Sol bin start (deg)")
                center = find("TAP-weighted Sol (deg)")
                flux = find("Flux@+6.5M (met / 1000 km^2 h)")
                if columns[flux + 1:flux + 3] != ["Flux CI low", "Flux CI high"]:
                    raise ValueError("missing +6.5 flux confidence interval")
                raw = "Flux@+6.5M no diurnal corr"
                corrected = meta.get("Diurnal correction", "False")
                if corrected not in ("True", "False") or columns.count(raw) != int(corrected == "True"):
                    raise ValueError("inconsistent diurnal correction fields")
            continue
        if columns is None or boundary:
            raise ValueError(f"unexpected data at line {line_no}")
        try:
            row = [x.strip() for x in next(csv.reader([line], strict=True))]
            left = number(row[start])
            if left <= previous_start or (samples and samples[-1][0] > left):
                raise ValueError("unordered or overlapping bins")
            previous_start = left
            # Last row gives the right edge only. Some files omit one trailing comma.
            if len(row) in (len(columns)-1, len(columns)) and all(
                    not val for i, val in enumerate(row) if i != start):
                boundary = True
                continue
            if len(row) != len(columns):
                raise ValueError("unexpected column count")
            values = [number(v) for v in row]
            longitude = values[center]
            if longitude < left or (samples and longitude <= samples[-1][0]):
                raise ValueError("invalid TAP-weighted longitude")
            rate, lower, upper = (v / 1000 for v in values[flux:flux + 3])
            if not 0 <= lower <= rate <= upper:
                raise ValueError("invalid flux or confidence interval")
            samples.append((longitude, rate, lower, upper))
        except (ValueError, IndexError, csv.Error) as error:
            raise ValueError(f"invalid measurement at line {line_no}: {error}") from error

    if columns is None or not boundary or len(samples) < 2:
        raise ValueError("incomplete GMN table or missing final boundary")
    if meta.get("Shower") != shower:
        raise ValueError("expected shower " + shower)

    def quantity(key, unit=""):
        fields = meta.get(key, "").split()
        if not fields or fields[1:] != unit.split():
            raise ValueError(f"expected {key} in {unit or 'dimensionless units'}")
        return number(fields[0])

    mass = quantity("m_lim @ +6.5M", "kg")
    s, r = quantity("s"), quantity("r")
    ci = quantity("CI int.", "%")
    if mass <= 0 or s <= 1 or r <= 1 or not 0 < ci < 100:
        raise ValueError("invalid limiting mass, indices or confidence level")
    return FluxTable(shower, mass, s, r, ci, corrected == "True", tuple(samples))


def read_sources(folder: Path):
    manifest = json.loads((folder / "manifest.json").read_text(encoding="utf-8"))
    if (manifest["schema"], manifest["shower"], manifest["datasetVersion"]) != (1, "PER", 1):
        raise ValueError("expected the PER v1 source manifest")
    tables = {}
    for item in manifest["files"]:
        year = item["year"]
        if year in tables or item["file"] != f"PER-{year}.csv" or not re.fullmatch(
                r"https://globalmeteornetwork.org/flux/csv/flux_PER_sol%3D123\.00-147\.00_year_"
                + str(year) + r"\.csv", item["url"]):
            raise ValueError(f"invalid or duplicate archive for {year}")
        raw = (folder / item["file"]).read_bytes()
        if hashlib.sha256(raw).hexdigest() != item["sha256"]:
            raise ValueError(f"source checksum mismatch for {year}")
        try:
            table = read_flux(raw.decode("utf-8-sig").splitlines(), "PER")
        except ValueError as exc:
            raise ValueError(f"{year}: {exc}") from exc
        if (table.mass_limit_kg, table.mass_index, table.population_index,
                table.diurnal, table.confidence_percent) != (
                item["massLimitKg"], item["massIndex"], item["populationIndex"],
                item["diurnalCorrection"], item["confidencePercent"]):
            raise ValueError(f"calibration metadata mismatch for {year}")
        tables[year] = table
    if set(tables) != set(range(2020, 2026)):
        raise ValueError("expected exactly the 2020–2025 archives")
    return tables
