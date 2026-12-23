"""
SKYTRACE GPU Aircraft Image Classifier Trainer (PyTorch + CUDA AMP).

Trains a combined civilian + military + helicopter aircraft recognition model
using the datasets downloaded into C:\\skytrace_data\\:
  - FGVC-Aircraft (aircraft families: Boeing 737, Airbus A320, Gulfstream, etc.)
  - Military Aircraft Detection Dataset (Hugging Face)
  - tlkh/milair-dataset (F-15, F-16, Apache, Chinook, Seahawk)

Outputs:
  - C:\\skytrace_data\\models\\skytrace_aircraft_classifier.pt
  - C:\\skytrace_data\\models\\model_metadata.json

Usage:
  cd backend
  .\\venv\\Scripts\\python.exe train_aircraft_model.py --epochs 12 --batch-size 32
"""

import argparse
import json
import random
import time
from collections import Counter
from pathlib import Path

import torch
import torch.nn as nn
from PIL import Image
from torch.utils.data import DataLoader, Dataset
from torchvision import models, transforms

DATA_ROOT = Path(r"C:\skytrace_data")
MODEL_DIR = DATA_ROOT / "models"
CHECKPOINT_PATH = MODEL_DIR / "skytrace_aircraft_classifier.pt"
META_PATH = MODEL_DIR / "model_metadata.json"

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}
HELI_HINTS = (
    "apache", "chinook", "blackhawk", "black hawk", "seahawk",
    "uh-60", "uh60", "ah-64", "ah64", "ch-47", "ch47", "ch53",
    "mi-", "mi24", "mi26", "mi28", "mi8", "dhruv", "rudra",
    "heli", "nh90", "v-22", "v22", "v280", "osprey", "h60",
    "ka-52", "ka52", "ka27", "wz10", "wz9", "z10", "z19", "z21",
)
CIVILIAN_HF_CLASSES = {
    "a320", "a330", "a340", "a350", "a380",
    "b737", "b747", "b757", "b767", "b777", "b787",
    "737", "747", "757", "767", "777", "787",
    "airbus", "boeing",
}


def _clean_label(raw: str) -> str:
    return raw.strip().replace("_", " ").replace("-", "-").strip()


def _is_heli(name: str) -> bool:
    low = name.lower()
    return any(h in low for h in HELI_HINTS)


def collect_fgvc_family(fgvc_root: Path) -> tuple[list[tuple[Path, str]], dict[str, dict]]:
    """Collect FGVC-Aircraft 70-family classification samples."""
    data_dir = fgvc_root / "fgvc-aircraft-2013b" / "data"
    if not data_dir.exists():
        # Handle alternate extraction nesting
        matches = list(fgvc_root.rglob("images_family_trainval.txt"))
        if not matches:
            return [], {}
        data_dir = matches[0].parent

    images_dir = data_dir / "images"
    samples: list[tuple[Path, str]] = []
    class_info: dict[str, dict] = {}

    for split_file in ("images_family_trainval.txt", "images_family_test.txt"):
        txt = data_dir / split_file
        if not txt.exists():
            continue
        for line in txt.read_text(encoding="utf-8", errors="replace").splitlines():
            parts = line.strip().split(" ", 1)
            if len(parts) != 2:
                continue
            img_id, family = parts[0].strip(), parts[1].strip()
            img_path = images_dir / f"{img_id}.jpg"
            if not img_path.exists():
                continue
            cls_key = f"fgvc::{family}"
            samples.append((img_path, cls_key))
            if cls_key not in class_info:
                class_info[cls_key] = {
                    "display_name": family,
                    "domain": "helicopter" if _is_heli(family) else "civilian",
                    "dataset": "fgvc_aircraft",
                }
    print(f"[DATA] FGVC-Aircraft: {len(samples):,} images across {len(class_info)} families")
    return samples, class_info


def collect_folder_dataset(
    root: Path,
    prefix: str,
    default_domain: str,
    dataset_name: str,
    max_per_class: int = 300,
    min_per_class: int = 12,
) -> tuple[list[tuple[Path, str]], dict[str, dict]]:
    """Collect images organized in <class_name>/*.jpg folders (handles nested crop/dataset dirs)."""
    if not root.exists():
        return [], {}

    # Detect best folder containing class subdirectories with images
    candidate_dirs = [root]
    for sub in ("cropped", "dataset", "crop", "images", "train"):
        p = root / sub
        if p.is_dir():
            candidate_dirs.append(p)
    # Also scan 1 level deep (e.g. milair-dataset-master/)
    for child in root.iterdir():
        if child.is_dir():
            candidate_dirs.append(child)
            for sub in ("cropped", "dataset", "crop", "images", "train"):
                p = child / sub
                if p.is_dir():
                    candidate_dirs.append(p)

    best_map: dict[str, list[Path]] = {}
    for cand in candidate_dirs:
        local_map: dict[str, list[Path]] = {}
        for d in cand.iterdir():
            if not d.is_dir() or d.name.startswith("."):
                continue
            imgs = [p for p in d.iterdir() if p.is_file() and p.suffix.lower() in IMAGE_EXTS]
            if len(imgs) >= min_per_class:
                local_map[d.name] = imgs
        if len(local_map) > len(best_map):
            best_map = local_map

    rng = random.Random(42)
    samples: list[tuple[Path, str]] = []
    class_info: dict[str, dict] = {}

    for raw_name, imgs in best_map.items():
        if len(imgs) > max_per_class:
            imgs = rng.sample(imgs, max_per_class)
        display = _clean_label(raw_name)
        cls_key = f"{prefix}::{raw_name}"
        low_raw = raw_name.strip().lower()
        if _is_heli(display):
            domain = "helicopter"
        elif low_raw in CIVILIAN_HF_CLASSES:
            domain = "civilian"
        else:
            domain = default_domain
        class_info[cls_key] = {
            "display_name": display,
            "domain": domain,
            "dataset": dataset_name,
        }
        for p in imgs:
            samples.append((p, cls_key))

    print(f"[DATA] {dataset_name}: {len(samples):,} images across {len(class_info)} classes")
    return samples, class_info


class AircraftDataset(Dataset):
    def __init__(self, items: list[tuple[Path, int]], transform):
        self.items = items
        self.transform = transform

    def __len__(self) -> int:
        return len(self.items)

    def __getitem__(self, idx: int):
        path, label = self.items[idx]
        try:
            img = Image.open(path).convert("RGB")
        except Exception:
            img = Image.new("RGB", (224, 224), (10, 14, 20))
        return self.transform(img), label


def build_model(arch: str, num_classes: int) -> nn.Module:
    if arch == "convnext_tiny":
        m = models.convnext_tiny(weights=models.ConvNeXt_Tiny_Weights.DEFAULT)
        m.classifier[2] = nn.Linear(m.classifier[2].in_features, num_classes)
        return m
    if arch == "resnet50":
        m = models.resnet50(weights=models.ResNet50_Weights.DEFAULT)
        m.fc = nn.Linear(m.fc.in_features, num_classes)
        return m
    m = models.efficientnet_b0(weights=models.EfficientNet_B0_Weights.DEFAULT)
    m.classifier[1] = nn.Linear(m.classifier[1].in_features, num_classes)
    return m


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--arch", default="efficientnet_b0", choices=["efficientnet_b0", "convnext_tiny", "resnet50"])
    parser.add_argument("--epochs", type=int, default=10)
    parser.add_argument("--batch-size", type=int, default=32)
    parser.add_argument("--img-size", type=int, default=224)
    parser.add_argument("--lr", type=float, default=3e-4)
    parser.add_argument("--max-per-class", type=int, default=260)
    args = parser.parse_args()

    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"[TRAIN] Device: {device} | Arch: {args.arch} | Epochs: {args.epochs}")

    all_samples: list[tuple[Path, str]] = []
    class_info: dict[str, dict] = {}
    used_datasets: list[str] = []

    fgvc_s, fgvc_i = collect_fgvc_family(DATA_ROOT / "fgvc_aircraft")
    if fgvc_s:
        all_samples.extend(fgvc_s)
        class_info.update(fgvc_i)
        used_datasets.append("FGVC-Aircraft")

    mil_s, mil_i = collect_folder_dataset(
        DATA_ROOT / "military_aircraft",
        prefix="mil",
        default_domain="military",
        dataset_name="military_aircraft_detection",
        max_per_class=args.max_per_class,
        min_per_class=5,
    )
    if mil_s:
        all_samples.extend(mil_s)
        class_info.update(mil_i)
        used_datasets.append("Military Aircraft Detection")

    ma_s, ma_i = collect_folder_dataset(
        DATA_ROOT / "milair",
        prefix="milair",
        default_domain="military",
        dataset_name="milair_dataset",
        max_per_class=args.max_per_class,
    )
    if ma_s:
        all_samples.extend(ma_s)
        class_info.update(ma_i)
        used_datasets.append("tlkh/milair-dataset")

    if not all_samples:
        raise RuntimeError("No image datasets found in C:\\skytrace_data")

    # Cap per-class count for balanced training
    rng = random.Random(42)
    by_class: dict[str, list[Path]] = {}
    for p, c in all_samples:
        by_class.setdefault(c, []).append(p)

    classes = sorted(by_class.keys())
    class_to_idx = {c: i for i, c in enumerate(classes)}

    train_items: list[tuple[Path, int]] = []
    val_items: list[tuple[Path, int]] = []

    for cls_name in classes:
        imgs = by_class[cls_name][:]
        rng.shuffle(imgs)
        if len(imgs) > args.max_per_class:
            imgs = imgs[: args.max_per_class]
        split = max(1, int(len(imgs) * 0.85))
        idx = class_to_idx[cls_name]
        for p in imgs[:split]:
            train_items.append((p, idx))
        for p in imgs[split:]:
            val_items.append((p, idx))

    print(
        f"[DATA] Combined: {len(classes)} classes | "
        f"{len(train_items):,} train | {len(val_items):,} val | datasets={used_datasets}"
    )

    train_tf = transforms.Compose(
        [
            transforms.RandomResizedCrop(args.img_size, scale=(0.72, 1.0)),
            transforms.RandomHorizontalFlip(),
            transforms.ColorJitter(brightness=0.18, contrast=0.18, saturation=0.12),
            transforms.ToTensor(),
            transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
        ]
    )
    val_tf = transforms.Compose(
        [
            transforms.Resize((args.img_size, args.img_size)),
            transforms.ToTensor(),
            transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
        ]
    )

    train_loader = DataLoader(
        AircraftDataset(train_items, train_tf),
        batch_size=args.batch_size,
        shuffle=True,
        num_workers=2,
        pin_memory=(device.type == "cuda"),
    )
    val_loader = DataLoader(
        AircraftDataset(val_items, val_tf),
        batch_size=args.batch_size,
        shuffle=False,
        num_workers=2,
        pin_memory=(device.type == "cuda"),
    )

    model = build_model(args.arch, len(classes)).to(device)
    criterion = nn.CrossEntropyLoss(label_smoothing=0.05)
    optimizer = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=1e-4)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=args.epochs)
    scaler = torch.amp.GradScaler("cuda", enabled=(device.type == "cuda"))

    best_acc = 0.0
    best_top5 = 0.0
    t_start = time.time()

    for epoch in range(1, args.epochs + 1):
        ep_t0 = time.time()
        model.train()
        running_loss = 0.0
        for imgs, targets in train_loader:
            imgs = imgs.to(device, non_blocking=True)
            targets = targets.to(device, non_blocking=True)
            optimizer.zero_grad(set_to_none=True)
            with torch.amp.autocast("cuda", enabled=(device.type == "cuda")):
                logits = model(imgs)
                loss = criterion(logits, targets)
            scaler.scale(loss).backward()
            scaler.step(optimizer)
            scaler.update()
            running_loss += loss.item() * imgs.size(0)
        scheduler.step()

        model.eval()
        correct = 0
        top5_correct = 0
        total = 0
        with torch.no_grad():
            for imgs, targets in val_loader:
                imgs = imgs.to(device, non_blocking=True)
                targets = targets.to(device, non_blocking=True)
                with torch.amp.autocast("cuda", enabled=(device.type == "cuda")):
                    logits = model(imgs)
                _, preds = torch.topk(logits, k=min(5, len(classes)), dim=1)
                total += targets.size(0)
                correct += (preds[:, 0] == targets).sum().item()
                top5_correct += (preds == targets.unsqueeze(1)).any(dim=1).sum().item()

        val_acc = 100.0 * correct / max(1, total)
        top5_acc = 100.0 * top5_correct / max(1, total)
        train_loss = running_loss / max(1, len(train_items))
        print(
            f"Epoch {epoch:02d}/{args.epochs} | loss={train_loss:.4f} | "
            f"val_acc={val_acc:.2f}% | top5={top5_acc:.2f}% | {time.time() - ep_t0:.1f}s",
            flush=True,
        )

        if val_acc > best_acc:
            best_acc = val_acc
            best_top5 = top5_acc
            torch.save(model.state_dict(), CHECKPOINT_PATH)
            meta = {
                "architecture": args.arch,
                "image_size": args.img_size,
                "classes": classes,
                "class_info": class_info,
                "val_accuracy": round(best_acc, 2),
                "top5_accuracy": round(best_top5, 2),
                "datasets": used_datasets,
                "epochs_trained": epoch,
                "train_samples": len(train_items),
                "val_samples": len(val_items),
                "domain_counts": dict(Counter(v["domain"] for v in class_info.values())),
            }
            META_PATH.write_text(json.dumps(meta, indent=2), encoding="utf-8")

    print(
        f"\n[DONE] Best val_acc={best_acc:.2f}% | top5={best_top5:.2f}% "
        f"| total={time.time() - t_start:.1f}s | saved={CHECKPOINT_PATH}"
    )


if __name__ == "__main__":
    main()
