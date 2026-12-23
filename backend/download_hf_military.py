"""
Fast multi-threaded downloader & cropper for the Hugging Face
`a2015003713/military-aircraft-detection-dataset` (114 classes).

Reads local `metadata.jsonl` + `categories_map.json` (zero HF API pagination!),
selects a balanced set across ALL 114 classes, downloads images from HF CDN,
crops bounding boxes in memory with 12% padding, and saves clean JPEGs into
C:\\skytrace_data\\military_aircraft\\cropped\\<class_name>\\.
"""

import io
import json
import random
import time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import httpx
from PIL import Image

BASE_DIR = Path(r"C:\skytrace_data\military_aircraft")
META_PATH = BASE_DIR / "metadata.jsonl"
CAT_MAP_PATH = BASE_DIR / "categories_map.json"
OUT_DIR = BASE_DIR / "cropped"

HF_RESOLVE = "https://huggingface.co/datasets/a2015003713/military-aircraft-detection-dataset/resolve/main"
TARGET_PER_CLASS = 50
WORKERS = 16


def fetch_and_crop(client: httpx.Client, task: dict) -> int:
    # Actual HF repo stores files at images/<bucket>/<hash>.jpg (without split subfolder)
    rel_path = (
        task["file_name"]
        .replace("images/train/", "images/")
        .replace("images/val/", "images/")
        .replace("images/test/", "images/")
    )
    url = f"{HF_RESOLVE}/{rel_path}"
    try:
        r = client.get(url, timeout=25)
        if r.status_code != 200:
            return 0
        img = Image.open(io.BytesIO(r.content)).convert("RGB")
        w, h = img.size
        saved = 0
        stem = Path(task["file_name"]).stem
        for idx, (bbox, cat_name) in enumerate(task["boxes"]):
            x, y, bw, bh = bbox
            if bw < 28 or bh < 28:
                continue
            pad_x, pad_y = bw * 0.12, bh * 0.12
            x1 = max(0, int(x - pad_x))
            y1 = max(0, int(y - pad_y))
            x2 = min(w, int(x + bw + pad_x))
            y2 = min(h, int(y + bh + pad_y))
            if x2 - x1 < 24 or y2 - y1 < 24:
                continue
            cls_dir = OUT_DIR / cat_name
            cls_dir.mkdir(parents=True, exist_ok=True)
            out_path = cls_dir / f"{stem}_{idx}.jpg"
            if out_path.exists():
                continue
            crop = img.crop((x1, y1, x2, y2))
            crop.thumbnail((448, 448))
            crop.save(out_path, quality=90)
            saved += 1
        return saved
    except Exception:
        return 0


def main() -> None:
    t0 = time.time()
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    cat_map = json.loads(CAT_MAP_PATH.read_text(encoding="utf-8"))

    # Group image records by rarest category first for maximum balance across all 114 classes
    by_class: dict[str, list[dict]] = defaultdict(list)
    with META_PATH.open(encoding="utf-8") as f:
        for line in f:
            rec = json.loads(line)
            objs = rec.get("objects") or {}
            bboxes = objs.get("bbox") or []
            cats = objs.get("categories") or []
            if not bboxes or len(bboxes) != len(cats):
                continue
            boxes_named = []
            seen_cats = set()
            for bbox, cid in zip(bboxes, cats):
                cname = cat_map.get(str(cid))
                if not cname:
                    continue
                boxes_named.append((bbox, cname))
                seen_cats.add(cname)
            if not boxes_named:
                continue
            item = {"file_name": rec["file_name"], "boxes": boxes_named}
            for cn in seen_cats:
                by_class[cn].append(item)

    rng = random.Random(42)
    selected_files: dict[str, dict] = {}
    class_counts: dict[str, int] = defaultdict(int)

    for cname in sorted(by_class.keys()):
        candidates = by_class[cname][:]
        rng.shuffle(candidates)
        for item in candidates:
            if class_counts[cname] >= TARGET_PER_CLASS:
                break
            fn = item["file_name"]
            if fn not in selected_files:
                selected_files[fn] = item
                for _, bc in item["boxes"]:
                    class_counts[bc] += 1

    tasks = list(selected_files.values())
    print(f"[HF-MIL] Downloading {len(tasks):,} balanced images covering {len(class_counts)}/114 classes...")

    total_saved = 0
    done = 0
    limits = httpx.Limits(max_connections=WORKERS, max_keepalive_connections=WORKERS)
    with httpx.Client(follow_redirects=True, limits=limits) as client:
        with ThreadPoolExecutor(max_workers=WORKERS) as pool:
            futures = [pool.submit(fetch_and_crop, client, t) for t in tasks]
            for fut in as_completed(futures):
                total_saved += fut.result()
                done += 1
                if done % 250 == 0 or done == len(tasks):
                    print(
                        f"  [{done:,}/{len(tasks):,}] crops saved: {total_saved:,} | "
                        f"{time.time() - t0:.1f}s",
                        flush=True,
                    )

    print(f"[DONE] Saved {total_saved:,} cropped aircraft across {OUT_DIR} in {time.time() - t0:.1f}s")


if __name__ == "__main__":
    main()
