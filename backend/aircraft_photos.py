"""
Real Aircraft Photograph Lookup Service for SKYTRACE.

Priority order:
  1. Exact live aircraft tail-number photograph from Planespotters.net free public API
     (matched by ICAO24 hex first, then registration). Cached in memory to respect API limits.
  2. Real local reference photograph from downloaded datasets on C:\\skytrace_data\\
     (FGVC-Aircraft 10,000 JPGs + Military Aircraft Detection 114 classes + MilAir 6 classes)
     matched by aircraft typecode/model when Planespotters has no photo for that exact hex.
"""

import os
import re
import time
from pathlib import Path
from typing import Optional

import httpx

DATA_ROOT = Path(r"C:\skytrace_data")
FGVC_DATA = DATA_ROOT / "fgvc_aircraft" / "fgvc-aircraft-2013b" / "data"
HF_CROPS = DATA_ROOT / "military_aircraft" / "cropped"
MILAIR_CROPS = DATA_ROOT / "milair" / "cropped"

CONTACT_EMAIL = os.getenv("PLANESPOTTERS_CONTACT", "tarunkushwaha5656@gmail.com")
USER_AGENT = f"SKYTRACE/2.0 (personal aviation tracker; {CONTACT_EMAIL})"

CACHE_TTL_SECONDS = 6 * 3600  # 6 hours
NEGATIVE_TTL_SECONDS = 15 * 60  # 15 min for misses


class LocalPhotoIndex:
    """Indexes one crisp sample photo per aircraft family/model from C:\\skytrace_data\\."""

    def __init__(self):
        self._by_key: dict[str, tuple[Path, str, str]] = {}  # norm_key -> (path, display_label, dataset)
        self._build()

    @staticmethod
    def _norm(text: str) -> str:
        return re.sub(r"[^a-z0-9]+", "", (text or "").lower())

    def _build(self) -> None:
        # 1. Military Aircraft Detection (114 classes incl. A320-A380, B737-B787, F15-F35, Tejas, Rafale, AH64)
        if HF_CROPS.exists():
            for cls_dir in sorted(HF_CROPS.iterdir()):
                if not cls_dir.is_dir():
                    continue
                imgs = sorted(cls_dir.glob("*.jpg"))
                if not imgs:
                    continue
                # Pick a middle sample (usually clean side profile)
                sample = imgs[len(imgs) // 2]
                key = self._norm(cls_dir.name)
                if key:
                    self._by_key[key] = (sample, cls_dir.name, "Military Aircraft Dataset")

        # 2. MilAir (6 classes)
        if MILAIR_CROPS.exists():
            for cls_dir in sorted(MILAIR_CROPS.iterdir()):
                if not cls_dir.is_dir():
                    continue
                imgs = sorted(cls_dir.glob("*.jpg"))
                if not imgs:
                    continue
                key = self._norm(cls_dir.name)
                if key and key not in self._by_key:
                    self._by_key[key] = (imgs[len(imgs) // 2], cls_dir.name, "MilAir Dataset")

        # 3. FGVC-Aircraft (70 civil/commercial/regional families)
        fam_file = FGVC_DATA / "images_family_trainval.txt"
        img_dir = FGVC_DATA / "images"
        if fam_file.exists() and img_dir.exists():
            seen_families: set[str] = set()
            for line in fam_file.read_text(encoding="utf-8", errors="replace").splitlines():
                parts = line.strip().split(" ", 1)
                if len(parts) != 2:
                    continue
                img_id, family = parts[0].strip(), parts[1].strip()
                if family in seen_families:
                    continue
                img_path = img_dir / f"{img_id}.jpg"
                if img_path.exists():
                    seen_families.add(family)
                    key = self._norm(family)
                    if key:
                        self._by_key[key] = (img_path, family, "FGVC-Aircraft")

        print(f"[SKYTRACE Photos] Indexed {len(self._by_key)} local aircraft model photos")

    def match(
        self,
        typecode: Optional[str] = None,
        model: Optional[str] = None,
        manufacturer: Optional[str] = None,
    ) -> Optional[tuple[str, str, str]]:
        """Return (key, display_label, dataset_name) for the closest real local model photo."""
        candidates = [
            typecode or "",
            model or "",
            f"{manufacturer or ''} {model or ''}".strip(),
        ]
        # Direct common ICAO typecode aliases
        tc = (typecode or "").upper()
        alias_map = {
            "A20N": "a320",
            "A21N": "a320",
            "A19N": "a320",
            "A319": "a320",
            "A320": "a320",
            "A321": "a320",
            "A332": "a330",
            "A333": "a330",
            "A339": "a330",
            "A343": "a340",
            "A346": "a340",
            "A359": "a350",
            "A35K": "a350",
            "A388": "a380",
            "B38M": "b737",
            "B39M": "b737",
            "B737": "b737",
            "B738": "b737",
            "B739": "b737",
            "B744": "b747",
            "B748": "b747",
            "B752": "b757",
            "B763": "b767",
            "B772": "b777",
            "B77W": "b777",
            "B77L": "b777",
            "B788": "b787",
            "B789": "b787",
            "B78X": "b787",
            "AT76": "atr72",
            "AT75": "atr72",
            "H60": "uh60",
            "S70": "uh60",
            "C130": "c130",
            "C30J": "c130",
            "C17": "c17",
            "K35R": "kc135",
            "C5M": "c5",
            "GLF6": "gulfstream",
            "GLEX": "globalexpress",
        }
        if tc in alias_map and alias_map[tc] in self._by_key:
            k = alias_map[tc]
            _, label, ds = self._by_key[k]
            return k, label, ds

        # Exact normalized match
        for text in candidates:
            nk = self._norm(text)
            if nk and nk in self._by_key:
                _, label, ds = self._by_key[nk]
                return nk, label, ds

        # Substring match (prefer longest key like "boeing737" over "737")
        combined = " ".join(self._norm(c) for c in candidates if c)
        if combined:
            matches = [k for k in self._by_key if len(k) >= 3 and k in combined]
            if matches:
                best = max(matches, key=len)
                _, label, ds = self._by_key[best]
                return best, label, ds

        return None

    def get_file(self, key: str) -> Optional[Path]:
        entry = self._by_key.get(self._norm(key))
        return entry[0] if entry else None


class AircraftPhotoService:
    def __init__(self):
        self._cache: dict[str, tuple[float, dict]] = {}
        self.local_index = LocalPhotoIndex()

    async def _fetch_planespotters(
        self,
        icao24: str,
        registration: Optional[str],
    ) -> Optional[dict]:
        urls = [f"https://api.planespotters.net/pub/photos/hex/{icao24.lower()}"]
        if registration:
            urls.append(
                f"https://api.planespotters.net/pub/photos/reg/{registration.upper()}"
            )

        headers = {"User-Agent": USER_AGENT, "Accept": "application/json"}
        async with httpx.AsyncClient(timeout=8, follow_redirects=True) as client:
            for url in urls:
                try:
                    res = await client.get(url, headers=headers)
                    if res.status_code != 200:
                        continue
                    data = res.json()
                    photos = data.get("photos") or []
                    if not photos:
                        continue
                    p = photos[0]
                    thumb_lg = (p.get("thumbnail_large") or {}).get("src")
                    thumb_sm = (p.get("thumbnail") or {}).get("src")
                    if not thumb_lg and not thumb_sm:
                        continue
                    return {
                        "found": True,
                        "source": "planespotters",
                        "url": thumb_lg or thumb_sm,
                        "thumbnail_url": thumb_sm or thumb_lg,
                        "photographer": p.get("photographer"),
                        "link": p.get("link"),
                        "exact_match": True,
                    }
                except Exception:
                    continue
        return None

    async def _fetch_airport_data(
        self,
        icao24: str,
        registration: Optional[str],
    ) -> Optional[dict]:
        """Second exact-airframe free photo source (Airport-Data.com API)."""
        urls = [f"https://www.airport-data.com/api/ac_thumb.json?m={icao24.lower()}&n=1"]
        if registration:
            urls.append(
                f"https://www.airport-data.com/api/ac_thumb.json?r={registration.upper()}&n=1"
            )
        headers = {"User-Agent": USER_AGENT, "Accept": "application/json"}
        async with httpx.AsyncClient(timeout=8, follow_redirects=True) as client:
            for url in urls:
                try:
                    res = await client.get(url, headers=headers)
                    if res.status_code != 200:
                        continue
                    data = res.json()
                    items = data.get("data") or []
                    if not items:
                        continue
                    p = items[0]
                    img = p.get("image")
                    if not img:
                        continue
                    return {
                        "found": True,
                        "source": "airport_data",
                        "url": img,
                        "thumbnail_url": img,
                        "photographer": p.get("photographer") or "Airport-Data.com",
                        "link": p.get("link"),
                        "exact_match": True,
                    }
                except Exception:
                    continue
        return None

    async def get_photo(
        self,
        icao24: str,
        registration: Optional[str] = None,
        typecode: Optional[str] = None,
        model: Optional[str] = None,
        manufacturer: Optional[str] = None,
    ) -> dict:
        key = icao24.strip().lower()
        now = time.time()

        cached = self._cache.get(key)
        if cached and cached[0] > now:
            return cached[1]

        # 1. Exact tail-number photo from Planespotters.net
        ps = await self._fetch_planespotters(key, registration)
        if ps:
            self._cache[key] = (now + CACHE_TTL_SECONDS, ps)
            return ps

        # 2. Exact tail-number photo from Airport-Data.com
        ad = await self._fetch_airport_data(key, registration)
        if ad:
            self._cache[key] = (now + CACHE_TTL_SECONDS, ad)
            return ad

        # Never substitute a random photo from a different aircraft/airline when no exact photo exists.
        miss = {
            "found": False,
            "source": "none",
            "url": None,
            "thumbnail_url": None,
            "photographer": None,
            "link": None,
            "exact_match": False,
        }
        self._cache[key] = (now + NEGATIVE_TTL_SECONDS, miss)
        return miss


photo_service = AircraftPhotoService()
