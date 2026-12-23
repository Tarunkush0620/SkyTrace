export interface EtaResult {
  etaText: string;
  arrivalLocal: string;
  minutesRemaining: number;
}

/**
 * Compute approximate time remaining and estimated arrival time in the user's
 * local timezone based purely on live ADS-B ground speed and great-circle distance.
 */
export function computeEta(
  remainingKm: number | undefined,
  velocityMps: number | null | undefined,
  onGround: boolean
): EtaResult | null {
  if (onGround || !remainingKm || remainingKm <= 2 || !velocityMps || velocityMps < 25) {
    return null;
  }
  const speedKmh = velocityMps * 3.6;
  const hours = remainingKm / speedKmh;
  if (!Number.isFinite(hours) || hours <= 0 || hours > 24) return null;

  const totalMinutes = Math.max(1, Math.round(hours * 60));
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  const etaText = h > 0 ? `~${h}h ${m}m left` : `~${m}m left`;

  const arrival = new Date(Date.now() + totalMinutes * 60_000);
  const arrivalLocal = arrival.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  return { etaText, arrivalLocal, minutesRemaining: totalMinutes };
}

export function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}

export interface EmergencySquawkInfo {
  code: string;
  label: string;
  short: string;
}

export function getEmergencySquawk(squawk: string | null | undefined): EmergencySquawkInfo | null {
  const s = (squawk || "").trim();
  if (s === "7700") {
    return {
      code: "7700",
      label: "General Emergency Transponder Code",
      short: "Emergency",
    };
  }
  if (s === "7600") {
    return {
      code: "7600",
      label: "Radio Communication Failure Code",
      short: "Radio Failure",
    };
  }
  if (s === "7500") {
    return {
      code: "7500",
      label: "Unlawful Interference Transponder Code",
      short: "Unlawful Int.",
    };
  }
  return null;
}
