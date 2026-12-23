# Aircraft Image Datasets (Computer Vision Layer)

Keep computer-vision model training **separate from live ADS-B aircraft tracking**. A photograph classifier cannot determine whether a live ADS-B vector belongs to a military aircraft; use verified metadata (`datasets/processed/aircraft_metadata.db`) for live tracking, and use these datasets strictly for image/model recognition.

> **Storage Note:** Because this workspace lives inside OneDrive, the multi-GB image datasets below are **not** pre-downloaded into `OneDrive/Desktop/SkyTrace`. Download them to a local non-synced folder (e.g., `D:\skytrace_cv_data\`) when you are ready to train computer-vision models.

## Recommended Datasets

1. **FGVC-Aircraft (`fgvc_aircraft/`)** — ~2.75 GB, ~10,200 images, 102 variants / 70 families / 41 manufacturers.
   - Oxford download: https://www.robots.ox.ac.uk/~vgg/data/fgvc-aircraft/
   - Hugging Face: https://huggingface.co/datasets/Voxel51/FGVC-Aircraft
   - **License:** Non-commercial research only.

2. **Military Aircraft Detection Dataset (`military_aircraft/`)** — ~8.76 GB, 45,435 records, 103 military + 11 commercial types (YOLO/COCO).
   - Hugging Face: https://huggingface.co/datasets/a2015003713/military-aircraft-detection-dataset
   - Review dataset card and original source licenses before redistribution.

3. **Military Helicopter Dataset (`helicopters/`)** — ~6,010 images, 9 helicopter classes (Apache, Chinook, HAL Dhruv, Rudra, Mi-series).
   - Roboflow Universe (requires free Roboflow account/API key): https://universe.roboflow.com/military-helicopter/military-helicopter-dataset
   - Listed as CC BY 4.0; preserve attribution.
