"""Generate the display-only 6D sidecars. No change to the physical star catalog."""
from csv import DictReader, writer
from hashlib import sha256
from io import StringIO
from json import loads, dumps
from pathlib import Path
from subprocess import run
from sys import argv
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "src" / "assets"
LICENSE = "CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0/"
HYG = "https://raw.githubusercontent.com/astronexus/HYG-Database/main/hyg/CURRENT/hygdata_v41.csv"
HYG_HASH = "d9f69fd86bbf90a4e4d52b4c5c53eacfa6dfc0bfdef85bfd94f095e0bebe4ebd"
MODERN = "https://raw.githubusercontent.com/Stellarium/stellarium/b9c6058dcf7d28cf076b70e28a51a0cc9d7bb954/skycultures/modern/index.json"
MODERN_HASH = "a988b8b0062f86bcc09726f8f09d492300dec44ba0a968908dc7ae59494c93ec"

# Latin genitives use the IAU's three-letter codes.
# https://www.iau.org/IAU/Astronomy-FAQs/Constellations.aspx
GENITIVE = {
    "And": "Andromedae", "Ant": "Antliae", "Aps": "Apodis", "Aqr": "Aquarii",
    "Aql": "Aquilae", "Ara": "Arae", "Ari": "Arietis", "Aur": "Aurigae",
    "Boo": "Boötis", "Cae": "Caeli", "Cam": "Camelopardalis", "Cnc": "Cancri",
    "CVn": "Canum Venaticorum", "CMa": "Canis Majoris", "CMi": "Canis Minoris",
    "Cap": "Capricorni", "Car": "Carinae", "Cas": "Cassiopeiae", "Cen": "Centauri",
    "Cep": "Cephei", "Cet": "Ceti", "Cha": "Chamaeleontis", "Cir": "Circini",
    "Col": "Columbae", "Com": "Comae Berenices", "CrA": "Coronae Australis",
    "CrB": "Coronae Borealis", "Crv": "Corvi", "Crt": "Crateris", "Cru": "Crucis",
    "Cyg": "Cygni", "Del": "Delphini", "Dor": "Doradus", "Dra": "Draconis",
    "Equ": "Equulei", "Eri": "Eridani", "For": "Fornacis", "Gem": "Geminorum",
    "Gru": "Gruis", "Her": "Herculis", "Hor": "Horologii", "Hya": "Hydrae",
    "Hyi": "Hydri", "Ind": "Indi", "Lac": "Lacertae", "Leo": "Leonis",
    "LMi": "Leonis Minoris", "Lep": "Leporis", "Lib": "Librae", "Lup": "Lupi",
    "Lyn": "Lyncis", "Lyr": "Lyrae", "Men": "Mensae", "Mic": "Microscopii",
    "Mon": "Monocerotis", "Mus": "Muscae", "Nor": "Normae", "Oct": "Octantis",
    "Oph": "Ophiuchi", "Ori": "Orionis", "Pav": "Pavonis", "Peg": "Pegasi",
    "Per": "Persei", "Phe": "Phoenicis", "Pic": "Pictoris", "Psc": "Piscium",
    "PsA": "Piscis Austrini", "Pup": "Puppis", "Pyx": "Pyxidis", "Ret": "Reticuli",
    "Sge": "Sagittae", "Sgr": "Sagittarii", "Sco": "Scorpii", "Scl": "Sculptoris",
    "Sct": "Scuti", "Ser": "Serpentis", "Sex": "Sextantis", "Tau": "Tauri",
    "Tel": "Telescopii", "Tri": "Trianguli", "TrA": "Trianguli Australis",
    "Tuc": "Tucanae", "UMa": "Ursae Majoris", "UMi": "Ursae Minoris",
    "Vel": "Velorum", "Vir": "Virginis", "Vol": "Volantis", "Vul": "Vulpeculae",
}


def read(url, digest, file):
    if file:
        data = Path(file).read_bytes()
    else:
        with urlopen(url, timeout=90) as response:
            data = response.read()
    if sha256(data).hexdigest() != digest:
        raise ValueError("Unexpected checksum for " + url)
    return data.decode("utf-8")


def generate(hyg, modern):
    stars = {int(s["hip"]): s for s in DictReader(StringIO(hyg)) if s["hip"]}
    # This checked-in order also owns the HIP-indexed response in Recovery.
    catalog = (ASSETS / "catalog-hyg41.csv").read_text(encoding="ascii")
    visible = [int(row.split(",")[0]) for row in catalog.splitlines() if row[0].isdigit()]
    if len(visible) != 8870 or set(visible) != {
        hip for hip, s in stars.items() if s["mag"] and float(s["mag"]) <= 6.5
    }:
        raise ValueError("The selected HYG release and the runtime star catalog differ")
    output = StringIO()
    output.write(f"# Adapted from HYG 4.1 by David Nash (Astronexus) · {LICENSE}\n# {HYG}\n")
    rows = writer(output, lineterminator="\n")
    rows.writerow(["hip", "code", "bayer", "flamsteed", "proper"])
    for hip in visible:
        s = stars[hip]
        if any(c in s["proper"] for c in ',\n"') or s["con"] not in GENITIVE:
            raise ValueError(f"Invalid identity at HIP {hip}")
        rows.writerow([hip, s["con"], s["bayer"], s["flam"], s["proper"]])

    figures = []
    used = set()
    segments = set()
    for figure in loads(modern)["constellations"]:
        code = figure["id"].split()[-1]
        for line in figure["lines"]:
            if len(line) < 2:
                raise ValueError("Empty polyline in " + code)
            used.update(line)
            for a, b in zip(line, line[1:]):
                edge = tuple(sorted((a, b)))
                if a == b or edge in segments:
                    raise ValueError("Invalid edge in " + code)
                segments.add(edge)
        figures.append({
            "code": code,
            "name": figure["common_name"]["native"],
            "genitive": GENITIVE[code],
            "lines": figure["lines"],
        })
    if len(figures) != 88 or {f["code"] for f in figures} != set(GENITIVE):
        raise ValueError("Missing constellation")
    if len(segments) != 696 or len(used) != 711 or used.difference(visible) != {30665, 33165}:
        raise ValueError("Revisit guide registration before changing the selected data")
    extras = [{"hip": hip, "raDeg": float(stars[hip]["ra"]) * 15, "decDeg": float(stars[hip]["dec"])}
              for hip in sorted(used.difference(visible))]
    data = {
        "credits": ["Adapted from Stellarium Modern figure data", MODERN,
                    "Guide coordinates from HYG 4.1 by David Nash (Astronexus)", HYG, LICENSE],
        "anchors": extras,
        "figures": sorted(figures, key=lambda f: f["name"]),
    }
    target = ASSETS / "constellation-figures.json"
    formatted = run([ROOT / "node_modules/.bin/prettier", "--stdin-filepath", target],
                    cwd=ROOT, input=dumps(data, ensure_ascii=False).encode("utf-8"),
                    capture_output=True, check=True)
    target.write_bytes(formatted.stdout)
    (ASSETS / "stellar-identities.csv").write_bytes(output.getvalue().encode("utf-8"))


if __name__ == "__main__":
    if len(argv) not in (1, 3):
        raise SystemExit("Usage: python3 docs/import-identities.py [hygdata_v41.csv index.json]")
    h, m = argv[1:] if len(argv) == 3 else (None, None)
    generate(read(HYG, HYG_HASH, h), read(MODERN, MODERN_HASH, m))
