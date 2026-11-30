"""Real BMC road-works tenders -> ref/bmc_tender_roads.csv (one row per road named in a tender).

These are public tender documents from the BMC portal that list, ward by ward, the roads the BMC paid to
rebuild in cement concrete. They are the only public, road-level record of road works we found. Every road a
tender names will be dug up, rebuilt and (if utilities are not laid first) dug again.

  E-322  Eastern Suburbs, L / M-E / M-W / N / S / T wards     PDF dated 24 Jan 2024
  W-421  Zone III, H-East / H-West / K-East wards              PDF dated  2 Aug 2022
  W-414  Zone IV, K-West / P-South / P-North wards             PDF dated 24 Nov 2022

PDFs are downloaded to data/raw/digonce/tenders/ (git-ignored) and parsed with `pdftotext -layout`.
Usage: python tenders.py            (downloads if missing, parses, writes the CSV, prints a per-ward count)
"""
import csv
import re
import subprocess
import urllib.request

from config import HERE, RAW

DIR = RAW / "tenders"
OUT = HERE / "ref" / "bmc_tender_roads.csv"
TENDERS = {
    "E-322": {"file": "e322.pdf", "date": "2024-01-24",
              "url": "https://www.mcgm.gov.in/irj/go/km/docs/documents/Tenders/ETH/ETH_8000061452_E322%20LIST%20OF%20ROADS.pdf"},
    "W-421": {"file": "w421.pdf", "date": "2022-08-02",
              "url": "https://portal.mcgm.gov.in/irj/go/km/docs/documents/Tenders/ETH/ETH_7000021473_020922.pdf"},
    "W-414": {"file": "w414.pdf", "date": "2022-11-24",
              "url": "https://portal.mcgm.gov.in/irj/go/km/docs/documents/Tenders/ETH/ETH_7000026997_151222.pdf"},
}
# E-322 prints each ward once, in a merged cell centred on its block of rows, so blocks are read from the
# Sr. numbers: the ward label sits at the middle row of each block (checked by hand against road names,
# e.g. Swadeshi Mill Rd = Kurla, Deonar Colony = M/E, Sindhi Society = M/W, Garodia Nagar = N,
# Bhandup / Nahur = S, Mulund GVS / Nanepada = T).
E322_BLOCKS = [("L", 1, 39), ("M/E", 40, 108), ("M/W", 109, 162), ("N", 163, 187), ("S", 188, 210), ("T", 211, 261)]
WARD_NORM = {"H/EAST": "H/E", "H/WEST": "H/W", "K/EAST": "K/E", "K/WEST": "K/W", "P/SOUTH": "P/S", "P/NORTH": "P/N"}
NOISE = re.compile(r"^(Sr\.?|No\.?|Ward|Name of|From|To|W-4\d\d|Page|BRIHANMUMBAI|E-322|Sub:|List of Road|Eastern Suburbs|Strengthening)", re.I)


def text(name):
    pdf = DIR / TENDERS[name]["file"]
    if not pdf.exists():
        DIR.mkdir(parents=True, exist_ok=True)
        req = urllib.request.Request(TENDERS[name]["url"], headers={"User-Agent": "Mozilla/5.0"})
        pdf.write_bytes(urllib.request.urlopen(req, timeout=120).read())
    return subprocess.run(["pdftotext", "-layout", str(pdf), "-"], capture_output=True, text=True, check=True).stdout


def rows_from(lines, name_col_max):
    """Group a layout table into rows: numbered lines start a row; wrapped lines join the nearest numbered line."""
    numbered, loose = [], []
    lines = [re.sub(r"(?<=\s)(L Ward|M/E|M/W|N Ward|S Ward|T Ward)(?=\s)", lambda m: " " * len(m.group(1)), ln) for ln in lines]
    for i, ln in enumerate(lines):
        if not ln.strip() or NOISE.match(ln.strip()):
            continue
        m = re.match(r"^\s*(\d{1,3})(?:\s+(\d{1,3}))?\s{2,}(\S.*)?$", ln)
        if m:
            sr = int(m.group(2) or m.group(1))
            start = m.start(3) if m.group(3) else None
            chunk = re.split(r"\s{3,}", m.group(3) or "")[0] if start is not None and start < name_col_max else ""
            numbered.append([i, sr, [chunk]])
        else:
            lead = len(ln) - len(ln.lstrip())
            if lead < name_col_max:
                loose.append((i, re.split(r"\s{3,}", ln.strip())[0]))
    for i, chunk in loose:
        if re.fullmatch(r"[A-Z]/?[A-Za-z]*\s*(Ward)?", chunk) or not numbered:
            continue
        near = min(numbered, key=lambda r: (abs(r[0] - i), r[0] > i))
        if abs(near[0] - i) <= 2:
            near[2].insert(0 if i < near[0] else len(near[2]), chunk)
    return [(sr, " ".join(c for c in parts if c).strip()) for _, sr, parts in numbered]


def clean(name):
    name = re.sub(r"\s+", " ", name.replace("‐", "-")).strip(" ,.*")
    return re.sub(r"^[A-B]\)\s*", "", name)


def parse_e322():
    t = text("E-322").splitlines()
    out = []
    for sr, name in rows_from(t, 60):
        ward = next((w for w, a, b in E322_BLOCKS if a <= sr <= b), None)
        if ward and name:
            out.append(("E-322", ward, sr, clean(re.sub(r"^(L Ward|M/E|M/W|N Ward|S Ward|T Ward)\s+", "", name))))
    return out


def parse_western(tender, start_marker="7.5 List of Roads"):
    t = text(tender).splitlines()
    i0 = next(i for i, ln in enumerate(t) if start_marker in ln)
    i1 = next((i for i in range(i0 + 1, len(t)) if re.match(r"^\s*7\.6\b", t[i])), min(len(t), i0 + 900))
    out, ward, block = [], None, []

    def flush():
        if ward and block:
            hdr = next((ln for ln in block if re.search(r"Name of (the )?Road\s+From", ln)), "")
            col = hdr.index("From") - 1 if "From" in hdr else 52
            for sr, name in rows_from(block, col):
                if name:
                    out.append((tender, ward, sr, clean(name)))

    for ln in t[i0:i1]:
        m = re.match(r"^\s{10,}([A-Z]/[A-Za-z]+)\s+(?:WARD|Ward)\s*$", ln)
        if m:
            flush()
            ward, block = WARD_NORM.get(m.group(1).upper(), m.group(1).upper()), []
        else:
            block.append(ln)
    flush()
    return out


def main():
    rows = parse_e322() + parse_western("W-421") + parse_western("W-414")
    seen, keep = set(), []
    for r in rows:
        if (r[0], r[1], r[2]) in seen:
            continue
        seen.add((r[0], r[1], r[2]))
        keep.append(r)
    OUT.parent.mkdir(exist_ok=True)
    with OUT.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["tender", "tender_date", "ward", "sr", "road", "source_url"])
        for tender, ward, sr, road in keep:
            w.writerow([tender, TENDERS[tender]["date"], ward, sr, road, TENDERS[tender]["url"]])
    by = {}
    for r in keep:
        by[(r[0], r[1])] = by.get((r[0], r[1]), 0) + 1
    for k, n in sorted(by.items()):
        print(f"{k[0]} {k[1]:4} {n} roads")
    print(f"-> {OUT.relative_to(HERE)} ({len(keep)} roads)")


if __name__ == "__main__":
    main()
