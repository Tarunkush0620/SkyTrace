"""Merge OpenSky aircraft-database-complete-2024-06.csv into datasets/processed/aircraft_metadata.db."""

import csv
import sqlite3
import time
from pathlib import Path

from dataset_importer import DB_PATH, infer_operator_type

CSV_PATH = Path(r"C:\skytrace_data\registry\opensky_aircraft_db.csv")

UPSERT_SQL = """
INSERT INTO aircraft_metadata VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
ON CONFLICT(icao24) DO UPDATE SET
    registration = COALESCE(aircraft_metadata.registration, excluded.registration),
    typecode = COALESCE(aircraft_metadata.typecode, excluded.typecode),
    manufacturer = COALESCE(aircraft_metadata.manufacturer, excluded.manufacturer),
    aircraft_model = COALESCE(aircraft_metadata.aircraft_model, excluded.aircraft_model),
    operator = COALESCE(aircraft_metadata.operator, excluded.operator),
    owner = COALESCE(aircraft_metadata.owner, excluded.owner),
    built_year = COALESCE(aircraft_metadata.built_year, excluded.built_year),
    operator_type = CASE
        WHEN aircraft_metadata.is_military = 1 THEN 'military'
        WHEN aircraft_metadata.operator_type IS NOT NULL THEN aircraft_metadata.operator_type
        ELSE excluded.operator_type
    END,
    is_military = MAX(aircraft_metadata.is_military, excluded.is_military),
    verified = MAX(aircraft_metadata.verified, excluded.verified),
    source = CASE
        WHEN aircraft_metadata.source LIKE '%opensky_db%' THEN aircraft_metadata.source
        ELSE aircraft_metadata.source || ',opensky_db'
    END
"""


def main() -> None:
    if not CSV_PATH.exists():
        raise FileNotFoundError(CSV_PATH)
    t0 = time.time()
    conn = sqlite3.connect(DB_PATH)
    conn.execute("PRAGMA journal_mode = OFF")
    conn.execute("PRAGMA synchronous = OFF")

    batch = []
    count = 0
    with CSV_PATH.open(encoding="utf-8", errors="replace") as f:
        reader = csv.DictReader(f, quotechar="'")
        for r in reader:
            icao = (r.get("icao24") or "").strip().lower()
            if len(icao) != 6:
                continue
            reg = (r.get("registration") or "").strip() or None
            tc = (r.get("typecode") or "").strip().upper() or None
            mfg = (r.get("manufacturerName") or "").strip() or None
            model = (r.get("model") or "").strip() or None
            if model and model.lower() == "unknow":
                model = None
            op = (r.get("operator") or "").strip() or None
            owner = (r.get("owner") or "").strip() or None
            built = (r.get("built") or "").strip() or None
            built = built[:4] if built and len(built) >= 4 else None
            cat_desc = (r.get("categoryDescription") or "").lower()
            is_heli = "rotorcraft" in cat_desc
            combined_owner = op or owner or ""
            op_type, verified = infer_operator_type(
                combined_owner,
                0,
                type_acft=("6" if is_heli else ""),
            )
            if combined_owner.strip().lower() == "private" and not op_type:
                op_type, verified = "private", 1
            if not any([reg, tc, mfg, model, op, owner, built, op_type]):
                continue
            batch.append(
                (
                    icao,
                    reg,
                    tc,
                    mfg,
                    model,
                    op or owner,
                    owner or op,
                    op_type,
                    built,
                    1 if op_type == "military" else 0,
                    "opensky_db",
                    verified,
                )
            )
            count += 1
            if len(batch) >= 20000:
                conn.executemany(UPSERT_SQL, batch)
                batch.clear()

    if batch:
        conn.executemany(UPSERT_SQL, batch)

    conn.commit()
    total = conn.execute("SELECT COUNT(*) FROM aircraft_metadata").fetchone()[0]
    bd = conn.execute(
        "SELECT COALESCE(operator_type, 'unclassified'), COUNT(*) FROM aircraft_metadata GROUP BY 1 ORDER BY 2 DESC"
    ).fetchall()
    conn.close()

    size_mb = DB_PATH.stat().st_size / (1024 * 1024)
    print(f"[DONE] Merged {count:,} OpenSky DB rows in {time.time()-t0:.1f}s")
    print(f"       DB size: {size_mb:.1f} MB | Total unique aircraft: {total:,}")
    for k, v in bd:
        print(f"         - {k}: {v:,}")


if __name__ == "__main__":
    main()
