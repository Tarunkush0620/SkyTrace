"""
SKYTRACE Dataset Importer
Builds `datasets/processed/aircraft_metadata.db` (SQLite) from downloaded aviation datasets:
  1. ICAO Aircraft Type Designators (`datasets/aircraft_models/icao_types.csv`)
  2. OurAirports global reference (`datasets/airports/ourairports.csv`)
  3. tar1090-db global registry (`datasets/aircraft_registry/tar1090_aircraft.csv.gz` - 650k+ aircraft)
  4. FAA Aircraft Registry (`datasets/aircraft_registry/ReleasableAircraft.zip` - US daily MASTER + ACFTREF)

Usage:
  cd backend
  .\\venv\\Scripts\\python.exe dataset_importer.py
"""

import csv
import gzip
import io
import sqlite3
import time
import zipfile
from pathlib import Path
from typing import Optional

ROOT_DIR = Path(__file__).resolve().parent.parent
DATASETS_DIR = ROOT_DIR / "datasets"
DB_PATH = DATASETS_DIR / "processed" / "aircraft_metadata.db"

MILITARY_KEYWORDS = (
    "AIR FORCE",
    "ARMY",
    "NAVY",
    "MARINE CORPS",
    "COAST GUARD",
    "MINISTRY OF DEFEN",
    "DEPT OF DEFEN",
    "DEPARTMENT OF DEFEN",
    "DEFENSE",
    "ROYAL AIR FORCE",
    "ROYAL NAVY",
    "LUFTWAFFE",
    "USAF",
    "NAT. GUARD",
    "AIR NATIONAL GUARD",
    "MILITARY",
    "GENDARMERIE",
    "ARMADA",
    "EJERCITO DEL AIRE",
    "FORCA AEREA",
    "FUERZA AEREA",
)

CARGO_KEYWORDS = (
    "FEDERAL EXPRESS",
    "FEDEX",
    "UNITED PARCEL SERVICE",
    "UPS ",
    "ATLAS AIR",
    "CARGOLUX",
    "KALITTA AIR",
    "POLAR AIR CARGO",
    "ABX AIR",
    "AIR TRANSPORT INTERNATIONAL",
    "WESTERN GLOBAL",
    "DHL",
    "NIPPON CARGO",
    "CARGOJET",
    "SILK WAY",
    "AERO LOGIC",
    "AEROLOGIC",
    "PRIME AIR",
    "AMERICARE",
    "AMERIJET",
)

COMMERCIAL_KEYWORDS = (
    "AMERICAN AIRLINES",
    "DELTA AIR LINES",
    "UNITED AIRLINES",
    "SOUTHWEST AIRLINES",
    "JETBLUE",
    "ALASKA AIRLINES",
    "SPIRIT AIRLINES",
    "FRONTIER AIRLINES",
    "ALLEGIANT",
    "SUN COUNTRY",
    "HAWAIIAN AIRLINES",
    "SKYWEST",
    "REPUBLIC AIRWAYS",
    "MESA AIRLINES",
    "ENVOY AIR",
    "ENDEAVOR AIR",
    "PSA AIRLINES",
    "PIEDMONT AIRLINES",
    "HORIZON AIR",
    "INTERGLOBE AVIATION",
    "INDIGO",
    "AIR INDIA",
    "SPICEJET",
    "AKASA",
    "VISTARA",
    "BRITISH AIRWAYS",
    "LUFTHANSA",
    "AIR FRANCE",
    "KLM ",
    "EMIRATES",
    "ETIHAD",
    "QATAR AIRWAYS",
    "SINGAPORE AIRLINES",
    "RYANAIR",
    "EASYJET",
    "TURKISH AIRLINES",
    "CATHAY PACIFIC",
    "QANTAS",
    "JAPAN AIRLINES",
    "ALL NIPPON",
    "KOREAN AIR",
    "AIR CANADA",
    "WESTJET",
    "VIRGIN ATLANTIC",
    "VIRGIN AUSTRALIA",
    "IBERIA",
    "WIZZ AIR",
    "SCANDINAVIAN AIRLINES",
    "FINNAIR",
    "SWISS INTERNATIONAL",
    "AUSTRIAN AIRLINES",
    "BRUSSELS AIRLINES",
    "AER LINGUS",
    "TAP AIR",
    "LATAM",
    "AVIANCA",
    "AEROMEXICO",
    "COPA AIRLINES",
    "AIR CHINA",
    "CHINA EASTERN",
    "CHINA SOUTHERN",
    "THAI AIRWAYS",
    "MALAYSIA AIRLINES",
    "VIETNAM AIRLINES",
    "INDONESIA GARUDA",
    "LION AIR",
    "AIRASIA",
    "ETHIOPIAN AIRLINES",
    "EGYPTAIR",
    "SAUDIA",
    "FLYDUBAI",
    "AIR ARABIA",
)


def infer_operator_type(
    owner: str,
    is_military: int,
    type_acft: str = "",
    type_registrant: str = "",
) -> tuple[Optional[str], int]:
    """
    Conservatively derive operator_type only when backed by clear registry evidence.
    Returns (operator_type, verified_flag).
    """
    if is_military:
        return "military", 1

    upper = (owner or "").upper()
    if upper:
        if any(k in upper for k in MILITARY_KEYWORDS):
            return "military", 1
        if any(k in upper for k in CARGO_KEYWORDS):
            return "cargo", 1
        if any(k in upper for k in COMMERCIAL_KEYWORDS):
            return "commercial", 1

    if type_acft == "6":
        return "helicopter", 1

    if type_registrant in ("1", "2"):
        return "private", 1

    return None, 0


def init_schema(conn: sqlite3.Connection) -> None:
    conn.executescript(
        """
        DROP TABLE IF EXISTS aircraft_metadata;
        DROP TABLE IF EXISTS icao_types;
        DROP TABLE IF EXISTS airports;

        CREATE TABLE aircraft_metadata (
          icao24 TEXT PRIMARY KEY,
          registration TEXT,
          typecode TEXT,
          manufacturer TEXT,
          aircraft_model TEXT,
          operator TEXT,
          owner TEXT,
          operator_type TEXT,
          built_year TEXT,
          is_military INTEGER DEFAULT 0,
          source TEXT,
          verified INTEGER DEFAULT 0
        );

        CREATE TABLE icao_types (
          code TEXT PRIMARY KEY,
          aircraft TEXT,
          manufacturer TEXT,
          category TEXT
        );

        CREATE TABLE airports (
          ident TEXT PRIMARY KEY,
          icao_code TEXT,
          iata_code TEXT,
          name TEXT,
          municipality TEXT,
          iso_country TEXT,
          latitude REAL,
          longitude REAL,
          type TEXT
        );
        """
    )


def import_icao_types(conn: sqlite3.Connection) -> dict[str, tuple[str, str]]:
    path = DATASETS_DIR / "aircraft_models" / "icao_types.csv"
    type_map: dict[str, tuple[str, str]] = {}
    if not path.exists():
        print("[SKIP] icao_types.csv not found")
        return type_map

    rows = []
    with path.open(encoding="utf-8", errors="replace") as f:
        reader = csv.DictReader(f)
        for r in reader:
            code = (r.get("icao_type_designator") or "").strip().upper()
            aircraft = (r.get("aircraft") or "").strip()
            mfg = (r.get("manufacturer") or "").strip()
            cat = (r.get("category") or "").strip()
            if code:
                type_map[code] = (mfg, aircraft)
                rows.append((code, aircraft, mfg, cat))

    conn.executemany(
        "INSERT OR REPLACE INTO icao_types VALUES (?, ?, ?, ?)",
        rows,
    )
    print(f"[OK] Imported {len(rows):,} ICAO aircraft type designators")
    return type_map


def import_airports(conn: sqlite3.Connection) -> None:
    path = DATASETS_DIR / "airports" / "ourairports.csv"
    if not path.exists():
        print("[SKIP] ourairports.csv not found")
        return

    rows = []
    with path.open(encoding="utf-8", errors="replace") as f:
        reader = csv.DictReader(f)
        for r in reader:
            ap_type = (r.get("type") or "").strip()
            if ap_type not in ("large_airport", "medium_airport", "heliport"):
                continue
            ident = (r.get("ident") or "").strip()
            if not ident:
                continue
            try:
                lat = float(r["latitude_deg"])
                lon = float(r["longitude_deg"])
            except Exception:
                continue
            rows.append(
                (
                    ident,
                    (r.get("icao_code") or "").strip() or None,
                    (r.get("iata_code") or "").strip() or None,
                    (r.get("name") or "").strip() or None,
                    (r.get("municipality") or "").strip() or None,
                    (r.get("iso_country") or "").strip() or None,
                    lat,
                    lon,
                    ap_type,
                )
            )

    conn.executemany(
        "INSERT OR REPLACE INTO airports VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        rows,
    )
    print(f"[OK] Imported {len(rows):,} airports/heliports from OurAirports")


def import_tar1090(
    conn: sqlite3.Connection,
    icao_type_map: dict[str, tuple[str, str]],
) -> int:
    path = DATASETS_DIR / "aircraft_registry" / "tar1090_aircraft.csv.gz"
    if not path.exists():
        print("[SKIP] tar1090_aircraft.csv.gz not found")
        return 0

    batch = []
    count = 0
    mil_count = 0
    with gzip.open(path, "rt", encoding="utf-8", errors="replace") as f:
        for line in f:
            parts = line.rstrip("\r\n").split(";")
            if len(parts) < 5:
                continue
            icao = parts[0].strip().lower()
            if len(icao) != 6:
                continue

            reg = parts[1].strip() or None
            typecode = parts[2].strip().upper() or None
            flags = parts[3].strip()
            desc = parts[4].strip() or None
            year = parts[5].strip() if len(parts) > 5 else ""
            owner = parts[6].strip() if len(parts) > 6 else ""
            if owner.startswith("Miscode"):
                owner = ""

            # In tar1090-db CSV format, leading '1' bit marks military/government aircraft
            is_mil = 1 if (flags and flags[0] == "1") else 0
            if is_mil:
                mil_count += 1

            mfg = None
            model = desc
            if typecode and typecode in icao_type_map:
                mfg, mapped_model = icao_type_map[typecode]
                if not model:
                    model = mapped_model
            elif desc:
                first_tok = desc.split(" ")[0]
                if first_tok.isupper() and len(first_tok) >= 3:
                    mfg = first_tok.title()

            op_type, verified = infer_operator_type(owner, is_mil)

            batch.append(
                (
                    icao,
                    reg,
                    typecode,
                    mfg,
                    model,
                    owner or None,
                    owner or None,
                    op_type,
                    year or None,
                    is_mil,
                    "tar1090_db",
                    verified,
                )
            )
            count += 1

            if len(batch) >= 20000:
                conn.executemany(
                    "INSERT OR REPLACE INTO aircraft_metadata VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                    batch,
                )
                batch.clear()

    if batch:
        conn.executemany(
            "INSERT OR REPLACE INTO aircraft_metadata VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
            batch,
        )
    print(f"[OK] Imported {count:,} global aircraft from tar1090-db ({mil_count:,} flagged military/gov)")
    return count


def import_faa_registry(conn: sqlite3.Connection) -> int:
    zip_path = DATASETS_DIR / "aircraft_registry" / "ReleasableAircraft.zip"
    if not zip_path.exists():
        print("[SKIP] ReleasableAircraft.zip not found")
        return 0

    acft_ref: dict[str, tuple[str, str, str]] = {}
    with zipfile.ZipFile(zip_path) as z:
        with z.open("ACFTREF.txt") as raw:
            text = io.TextIOWrapper(raw, encoding="utf-8-sig", errors="replace")
            reader = csv.DictReader(text)
            for r in reader:
                code = (r.get("CODE") or "").strip()
                if code:
                    mfg = (r.get("MFR") or "").strip().title()
                    model = (r.get("MODEL") or "").strip()
                    t_acft = (r.get("TYPE-ACFT") or "").strip()
                    acft_ref[code] = (mfg, model, t_acft)

        print(f"[OK] Loaded {len(acft_ref):,} FAA aircraft reference models")

        batch = []
        count = 0
        with z.open("MASTER.txt") as raw:
            text = io.TextIOWrapper(raw, encoding="utf-8-sig", errors="replace")
            reader = csv.DictReader(text)
            for r in reader:
                icao = (r.get("MODE S CODE HEX") or "").strip().lower()
                if len(icao) != 6:
                    continue
                n_num = (r.get("N-NUMBER") or "").strip()
                reg = f"N{n_num}" if n_num else None
                mfr_code = (r.get("MFR MDL CODE") or "").strip()
                year = (r.get("YEAR MFR") or "").strip() or None
                owner = (r.get("NAME") or "").strip()
                owner_title = owner.title() if owner else None
                reg_type = (r.get("TYPE REGISTRANT") or "").strip()
                t_acft_master = (r.get("TYPE AIRCRAFT") or "").strip()

                mfg, model_name, t_acft_ref = acft_ref.get(mfr_code, ("", "", ""))
                t_acft = t_acft_master or t_acft_ref
                full_model = f"{mfg} {model_name}".strip() if model_name else None

                op_type, verified = infer_operator_type(
                    owner,
                    0,
                    type_acft=t_acft,
                    type_registrant=reg_type,
                )

                # Upsert: enrich existing tar1090 row while preserving tar1090 military flag & typecode
                batch.append(
                    (
                        icao,
                        reg,
                        None,  # keep existing typecode on conflict
                        mfg or None,
                        full_model,
                        owner_title,
                        owner_title,
                        op_type,
                        year,
                        1 if op_type == "military" else 0,
                        "faa_registry",
                        verified,
                    )
                )
                count += 1

                if len(batch) >= 15000:
                    conn.executemany(
                        """
                        INSERT INTO aircraft_metadata VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
                        ON CONFLICT(icao24) DO UPDATE SET
                            registration = COALESCE(excluded.registration, aircraft_metadata.registration),
                            manufacturer = COALESCE(excluded.manufacturer, aircraft_metadata.manufacturer),
                            aircraft_model = COALESCE(excluded.aircraft_model, aircraft_metadata.aircraft_model),
                            operator = COALESCE(excluded.operator, aircraft_metadata.operator),
                            owner = COALESCE(excluded.owner, aircraft_metadata.owner),
                            built_year = COALESCE(excluded.built_year, aircraft_metadata.built_year),
                            operator_type = CASE
                                WHEN aircraft_metadata.is_military = 1 THEN 'military'
                                WHEN excluded.operator_type IS NOT NULL THEN excluded.operator_type
                                ELSE aircraft_metadata.operator_type
                            END,
                            is_military = MAX(aircraft_metadata.is_military, excluded.is_military),
                            verified = MAX(aircraft_metadata.verified, excluded.verified),
                            source = aircraft_metadata.source || ',faa_registry'
                        """,
                        batch,
                    )
                    batch.clear()

        if batch:
            conn.executemany(
                """
                INSERT INTO aircraft_metadata VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
                ON CONFLICT(icao24) DO UPDATE SET
                    registration = COALESCE(excluded.registration, aircraft_metadata.registration),
                    manufacturer = COALESCE(excluded.manufacturer, aircraft_metadata.manufacturer),
                    aircraft_model = COALESCE(excluded.aircraft_model, aircraft_metadata.aircraft_model),
                    operator = COALESCE(excluded.operator, aircraft_metadata.operator),
                    owner = COALESCE(excluded.owner, aircraft_metadata.owner),
                    built_year = COALESCE(excluded.built_year, aircraft_metadata.built_year),
                    operator_type = CASE
                        WHEN aircraft_metadata.is_military = 1 THEN 'military'
                        WHEN excluded.operator_type IS NOT NULL THEN excluded.operator_type
                        ELSE aircraft_metadata.operator_type
                    END,
                    is_military = MAX(aircraft_metadata.is_military, excluded.is_military),
                    verified = MAX(aircraft_metadata.verified, excluded.verified),
                    source = aircraft_metadata.source || ',faa_registry'
                """,
                batch,
            )

    print(f"[OK] Merged {count:,} US FAA registry records into aircraft_metadata.db")
    return count


def main() -> None:
    t0 = time.time()
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    print(f"[SKYTRACE] Building metadata database at {DB_PATH}")

    conn = sqlite3.connect(DB_PATH)
    conn.execute("PRAGMA journal_mode = OFF")
    conn.execute("PRAGMA synchronous = OFF")
    conn.execute("PRAGMA temp_store = MEMORY")

    init_schema(conn)
    icao_type_map = import_icao_types(conn)
    import_airports(conn)
    import_tar1090(conn, icao_type_map)
    import_faa_registry(conn)

    conn.execute("CREATE INDEX IF NOT EXISTS idx_meta_reg ON aircraft_metadata(registration)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_meta_optype ON aircraft_metadata(operator_type)")
    conn.commit()

    total = conn.execute("SELECT COUNT(*) FROM aircraft_metadata").fetchone()[0]
    breakdown = conn.execute(
        "SELECT COALESCE(operator_type, 'unclassified'), COUNT(*) FROM aircraft_metadata GROUP BY 1 ORDER BY 2 DESC"
    ).fetchall()
    conn.close()

    size_mb = DB_PATH.stat().st_size / (1024 * 1024)
    print(f"\n[DONE] Built {DB_PATH.name} ({size_mb:.1f} MB) in {time.time() - t0:.1f}s")
    print(f"       Total unique aircraft: {total:,}")
    for label, cnt in breakdown:
        print(f"         - {label}: {cnt:,}")


if __name__ == "__main__":
    main()
