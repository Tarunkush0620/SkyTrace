"""
OpenSky Network REST API Client.
Uses OAuth2 Client Credentials when OPENSKY_CLIENT_ID and OPENSKY_CLIENT_SECRET are configured.
Falls back to unauthenticated (public rate-limited) access when credentials are blank.
Never uses deprecated HTTP Basic username/password authentication.
"""

import os
import time
from typing import Optional

import httpx
from dotenv import load_dotenv

from aircraft_classifier import classify_aircraft

load_dotenv()

TOKEN_URL = (
    "https://auth.opensky-network.org/auth/realms/"
    "opensky-network/protocol/openid-connect/token"
)
API_URL = "https://opensky-network.org/api"


class OpenSkyClient:
    def __init__(self):
        self.access_token: Optional[str] = None
        self.token_expiry: float = 0.0
        self.last_mode: str = "uninitialized"
        self.last_error: Optional[str] = None

    @property
    def client_id(self) -> str:
        return (os.getenv("OPENSKY_CLIENT_ID") or "").strip()

    @property
    def client_secret(self) -> str:
        return (os.getenv("OPENSKY_CLIENT_SECRET") or "").strip()

    @property
    def has_oauth_credentials(self) -> bool:
        return bool(self.client_id and self.client_secret)

    async def get_token(self) -> str:
        if self.access_token and time.time() < self.token_expiry - 60:
            return self.access_token

        if not self.has_oauth_credentials:
            raise RuntimeError("OpenSky OAuth2 credentials missing")

        async with httpx.AsyncClient(timeout=20) as client:
            response = await client.post(
                TOKEN_URL,
                data={
                    "grant_type": "client_credentials",
                    "client_id": self.client_id,
                    "client_secret": self.client_secret,
                },
                headers={"Content-Type": "application/x-www-form-urlencoded"},
            )
            response.raise_for_status()
            data = response.json()
            self.access_token = data["access_token"]
            self.token_expiry = time.time() + int(data.get("expires_in", 1800))
            return self.access_token

    async def get_states(
        self,
        lamin: Optional[float] = None,
        lomin: Optional[float] = None,
        lamax: Optional[float] = None,
        lomax: Optional[float] = None,
    ) -> tuple[dict, str]:
        """
        Fetch OpenSky state vectors.
        Returns (json_payload, source_label) where source_label is 'opensky_oauth' or 'opensky_public'.
        """
        params: dict[str, float | int] = {"extended": 1}
        bounds = {
            "lamin": lamin,
            "lomin": lomin,
            "lamax": lamax,
            "lomax": lomax,
        }
        params.update({k: v for k, v in bounds.items() if v is not None})

        headers: dict[str, str] = {"Accept": "application/json"}
        source = "opensky_public"

        if self.has_oauth_credentials:
            token = await self.get_token()
            headers["Authorization"] = f"Bearer {token}"
            source = "opensky_oauth"

        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.get(
                f"{API_URL}/states/all",
                params=params,
                headers=headers,
            )
            response.raise_for_status()
            self.last_mode = source
            self.last_error = None
            return response.json(), source

    async def get_track(self, icao24: str) -> Optional[dict]:
        """
        Fetch OpenSky track waypoints for a single aircraft if available.
        Requires OAuth2 credentials on most OpenSky tiers.
        """
        if not self.has_oauth_credentials:
            return None
        token = await self.get_token()
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.get(
                f"{API_URL}/tracks/all",
                params={"icao24": icao24.lower(), "time": 0},
                headers={"Authorization": f"Bearer {token}"},
            )
            if response.status_code != 200:
                return None
            return response.json()

    @staticmethod
    def normalize(data: dict) -> list[dict]:
        aircraft: list[dict] = []
        for state in data.get("states") or []:
            if len(state) < 17:
                continue
            lon = state[5]
            lat = state[6]
            if lon is None or lat is None:
                continue
            category = state[17] if len(state) > 17 else None
            classification = classify_aircraft(category)
            aircraft.append(
                {
                    "icao24": (state[0] or "").strip().lower(),
                    "callsign": (state[1] or "").strip(),
                    "origin_country": state[2] or "Unknown",
                    "time_position": state[3],
                    "last_contact": state[4],
                    "longitude": lon,
                    "latitude": lat,
                    "baro_altitude": state[7],
                    "on_ground": bool(state[8]),
                    "velocity": state[9],
                    "true_track": state[10],
                    "vertical_rate": state[11],
                    "squawk": state[14],
                    "category": category,
                    "aircraft_type": classification["type"],
                    "classification_source": classification["source"],
                    "classification_confidence": classification["confidence"],
                }
            )
        return aircraft


opensky = OpenSkyClient()
