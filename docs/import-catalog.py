"""Reproduce Emberwane's Hipparcos subset from the archived HYG 4.1 catalog.

Run with Python 3 from the repository root. The source CSV stays in memory.
"""
from csv import DictReader
from hashlib import sha256
from io import StringIO
from pathlib import Path
from urllib.request import urlopen

SOURCE = "https://raw.githubusercontent.com/astronexus/HYG-Database/main/hyg/CURRENT/hygdata_v41.csv"
DIGEST = "d9f69fd86bbf90a4e4d52b4c5c53eacfa6dfc0bfdef85bfd94f095e0bebe4ebd"
DESTINATION = Path("src/assets/catalog-hyg41.csv")

def subset(data):
    if sha256(data).hexdigest() != DIGEST:
        raise ValueError("Unexpected source catalog checksum")

    yield "# HYG 4.1 by David Nash (Astronexus), adapted by Emberwane."
    yield "# https://github.com/astronexus/HYG-Database/tree/main/hyg/CURRENT"
    yield "# Subset and source licensed under CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0/"
    yield "# Hipparcos sources through V = 6.5. Columns selected, coordinates J2000."
    yield "hip,ra_hours,dec_deg,v,b_v"

    rows = DictReader(StringIO(data.decode("utf-8")))
    for star in rows:
        if star["hip"] and star["mag"] and float(star["mag"]) <= 6.5:
            yield ",".join(star[key] for key in ("hip", "ra", "dec", "mag", "ci"))


if __name__ == "__main__":
    with urlopen(SOURCE, timeout=90) as response:
        catalog = "\n".join(subset(response.read())) + "\n"
    DESTINATION.write_bytes(catalog.encode("ascii"))
