"""
SKYTRACE Visual Aircraft Recognition Service (PyTorch / CUDA).

Kept strictly separate from live ADS-B telemetry classification:
- Live map classification uses verified registry metadata + ADS-B emitter categories.
- This module identifies aircraft photographs uploaded by users using a locally
  fine-tuned EfficientNet/ConvNeXt model trained on FGVC-Aircraft + Military Aircraft datasets.
"""

import io
import json
import os
from pathlib import Path
from typing import Optional

MODEL_DIR = Path(os.getenv("SKYTRACE_MODEL_DIR") or r"C:\skytrace_data\models")
CHECKPOINT_PATH = MODEL_DIR / "skytrace_aircraft_classifier.pt"
META_PATH = MODEL_DIR / "model_metadata.json"


class AircraftVisionModel:
    def __init__(self):
        self._model = None
        self._transform = None
        self._device = None
        self._meta: dict = {}
        self._loaded = False
        self._error: Optional[str] = None
        self._try_load()

    def _try_load(self) -> None:
        if not CHECKPOINT_PATH.exists() or not META_PATH.exists():
            self._loaded = False
            self._error = "Trained checkpoint not found yet"
            return

        try:
            import torch
            from torchvision import models, transforms

            meta = json.loads(META_PATH.read_text(encoding="utf-8"))
            classes: list[str] = meta["classes"]
            arch: str = meta.get("architecture", "efficientnet_b0")
            img_size: int = int(meta.get("image_size", 224))

            device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

            if arch == "convnext_tiny":
                model = models.convnext_tiny(weights=None)
                in_features = model.classifier[2].in_features
                model.classifier[2] = torch.nn.Linear(in_features, len(classes))
            elif arch == "resnet50":
                model = models.resnet50(weights=None)
                in_features = model.fc.in_features
                model.fc = torch.nn.Linear(in_features, len(classes))
            else:
                model = models.efficientnet_b0(weights=None)
                in_features = model.classifier[1].in_features
                model.classifier[1] = torch.nn.Linear(in_features, len(classes))

            state = torch.load(CHECKPOINT_PATH, map_location=device, weights_only=True)
            model.load_state_dict(state)
            model.to(device)
            model.eval()

            transform = transforms.Compose(
                [
                    transforms.Resize((img_size, img_size)),
                    transforms.ToTensor(),
                    transforms.Normalize(
                        mean=[0.485, 0.456, 0.406],
                        std=[0.229, 0.224, 0.225],
                    ),
                ]
            )

            self._model = model
            self._transform = transform
            self._device = device
            self._meta = meta
            self._loaded = True
            self._error = None
            print(
                f"[SKYTRACE Vision] Loaded {arch} ({len(classes)} classes) on {device}"
            )
        except Exception as exc:
            self._loaded = False
            self._error = str(exc)
            print(f"[SKYTRACE Vision] Could not load model: {exc}")

    def reload(self) -> None:
        self._model = None
        self._loaded = False
        self._try_load()

    @property
    def status(self) -> dict:
        if not self._loaded:
            return {
                "loaded": False,
                "error": self._error,
                "checkpoint_path": str(CHECKPOINT_PATH),
            }
        return {
            "loaded": True,
            "architecture": self._meta.get("architecture"),
            "device": str(self._device),
            "num_classes": len(self._meta.get("classes", [])),
            "val_accuracy": self._meta.get("val_accuracy"),
            "top5_accuracy": self._meta.get("top5_accuracy"),
            "datasets": self._meta.get("datasets", []),
            "image_size": self._meta.get("image_size", 224),
            "epochs_trained": self._meta.get("epochs_trained"),
            "train_samples": self._meta.get("train_samples"),
        }

    def predict(self, image_bytes: bytes, top_k: int = 5) -> dict:
        if not self._loaded or self._model is None or self._transform is None:
            raise RuntimeError(self._error or "Vision model is not loaded")

        import torch
        from PIL import Image

        img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
        tensor = self._transform(img).unsqueeze(0).to(self._device)

        with torch.no_grad():
            logits = self._model(tensor)
            probs = torch.softmax(logits, dim=1)[0]

        classes: list[str] = self._meta["classes"]
        class_info: dict = self._meta.get("class_info", {})
        k = min(top_k, len(classes))
        top_probs, top_idxs = torch.topk(probs, k=k)

        predictions = []
        for prob, idx in zip(top_probs.tolist(), top_idxs.tolist()):
            raw_label = classes[idx]
            info = class_info.get(raw_label, {})
            predictions.append(
                {
                    "label": info.get("display_name", raw_label),
                    "raw_class": raw_label,
                    "domain": info.get("domain", "civilian"),
                    "dataset": info.get("dataset", "unknown"),
                    "confidence": round(prob * 100, 2),
                }
            )

        return {
            "top_prediction": predictions[0] if predictions else None,
            "predictions": predictions,
            "architecture": self._meta.get("architecture"),
            "device": str(self._device),
            "note": "Image recognition is separate from live ADS-B tracking.",
        }


vision_model = AircraftVisionModel()
