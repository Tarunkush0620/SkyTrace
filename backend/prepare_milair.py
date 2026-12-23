"""Crop Pascal VOC annotated military aircraft from tlkh/milair-dataset into class folders."""

import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path
from PIL import Image

ROOT = Path(r"C:\skytrace_data\milair\milair-dataset-master")
ANN_DIR = ROOT / "annotations"
IMG_DIR = ROOT / "images"
OUT_DIR = Path(r"C:\skytrace_data\milair\cropped")

NAME_MAP = {
    "f15": "F-15 Eagle",
    "f16": "F-16 Fighting Falcon",
    "f18": "F-18 Hornet",
    "f22": "F-22 Raptor",
    "f35": "F-35 Lightning II",
    "a10": "A-10 Thunderbolt II",
    "ah64": "AH-64 Apache",
    "ch47": "CH-47 Chinook",
    "sh60": "SH-60 Seahawk",
    "uh60": "UH-60 Black Hawk",
    "b1": "B-1 Lancer",
    "b2": "B-2 Spirit",
    "b52": "B-52 Stratofortress",
    "c130": "C-130 Hercules",
    "c17": "C-17 Globemaster",
    "e2": "E-2 Hawkeye",
    "v22": "V-22 Osprey",
}


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    counts: Counter = Counter()

    for xml_path in sorted(ANN_DIR.glob("*.xml")):
        try:
            tree = ET.parse(xml_path)
            root = tree.getroot()
        except Exception:
            continue

        fname_el = root.find("filename")
        if fname_el is None or not fname_el.text:
            continue
        img_path = IMG_DIR / fname_el.text.strip()
        if not img_path.exists():
            continue

        try:
            img = Image.open(img_path).convert("RGB")
        except Exception:
            continue
        w, h = img.size

        for idx, obj in enumerate(root.findall("object")):
            name_el = obj.find("name")
            box_el = obj.find("bndbox")
            if name_el is None or box_el is None or not name_el.text:
                continue
            raw_cls = name_el.text.strip().lower()
            cls_name = NAME_MAP.get(raw_cls, raw_cls.upper())

            try:
                xmin = int(float(box_el.findtext("xmin", "0")))
                ymin = int(float(box_el.findtext("ymin", "0")))
                xmax = int(float(box_el.findtext("xmax", "0")))
                ymax = int(float(box_el.findtext("ymax", "0")))
            except ValueError:
                continue

            # Add 12% context padding around bounding box
            bw, bh = xmax - xmin, ymax - ymin
            if bw < 24 or bh < 24:
                continue
            pad_x, pad_y = int(bw * 0.12), int(bh * 0.12)
            crop = img.crop(
                (
                    max(0, xmin - pad_x),
                    max(0, ymin - pad_y),
                    min(w, xmax + pad_x),
                    min(h, ymax + pad_y),
                )
            )
            cls_dir = OUT_DIR / cls_name
            cls_dir.mkdir(parents=True, exist_ok=True)
            out_file = cls_dir / f"{xml_path.stem}_{idx}.jpg"
            crop.save(out_file, quality=92)
            counts[cls_name] += 1

    print(f"[DONE] Cropped {sum(counts.values())} military aircraft objects into {OUT_DIR}")
    for k, v in counts.most_common():
        print(f"  - {k}: {v}")


if __name__ == "__main__":
    main()
