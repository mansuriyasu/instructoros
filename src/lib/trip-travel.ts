'use client';

import { loadGoogleMapsPlaces } from '@/lib/google-maps-loader';
import { getAuthenticatedHeaders } from '@/lib/authenticated-fetch';

const MATRIX_TIMEOUT_MS = 12_000;

/** Drive minutes between two addresses; null when it couldn't be worked out. */
export type DriveTimeLookup = (origin: string, destination: string) => Promise<number | null>;

const pairKey = (origin: string, destination: string) => `${origin.trim().toLowerCase()}→${destination.trim().toLowerCase()}`;

/**
 * Real drive times from Google Maps for every origin/destination pair in one
 * request. Returns null if the Maps key doesn't allow the Distance Matrix
 * service, so callers can fall back to the estimate.
 */
async function googleDriveMatrix(addresses: string[], departure?: Date): Promise<Map<string, number> | null> {
  try {
    await loadGoogleMapsPlaces();
    const maps = (window as any).google?.maps;
    if (!maps?.DistanceMatrixService) return null;
    const service = new maps.DistanceMatrixService();
    const request: Record<string, unknown> = {
      origins: addresses,
      destinations: addresses,
      travelMode: maps.TravelMode.DRIVING,
      unitSystem: maps.UnitSystem.METRIC,
    };
    if (departure && departure.getTime() > Date.now()) {
      request.drivingOptions = { departureTime: departure, trafficModel: maps.TrafficModel?.BEST_GUESS || 'bestguess' };
    }
    const response = await Promise.race([
      service.getDistanceMatrix(request),
      new Promise<null>(resolve => window.setTimeout(() => resolve(null), MATRIX_TIMEOUT_MS)),
    ]);
    if (!response?.rows) return null;

    const result = new Map<string, number>();
    response.rows.forEach((row: any, originIndex: number) => {
      row.elements?.forEach((element: any, destinationIndex: number) => {
        if (element?.status !== 'OK') return;
        const seconds = element.duration_in_traffic?.value ?? element.duration?.value;
        if (typeof seconds === 'number') {
          result.set(pairKey(addresses[originIndex], addresses[destinationIndex]), Math.round(seconds / 60));
        }
      });
    });
    return result.size ? result : null;
  } catch {
    return null;
  }
}

async function estimateDriveMinutes(origin: string, destination: string): Promise<number | null> {
  try {
    const response = await fetch('/api/travel-time', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await getAuthenticatedHeaders()) },
      body: JSON.stringify({ origin, destination }),
    });
    const result = await response.json();
    const minutes = Number(result?.details?.travelTimeMinutes);
    return result?.ok && Number.isFinite(minutes) ? Math.round(minutes) : null;
  } catch {
    return null;
  }
}

/**
 * Prepares drive times for a trip. Uses one Google Maps request for all
 * stops when available (source "google"); otherwise each pair is estimated on
 * demand and remembered (source "estimate").
 */
export async function createDriveTimeLookup(addresses: string[], departure?: Date): Promise<{
  lookup: DriveTimeLookup;
  source: 'google' | 'estimate';
}> {
  const unique = [...new Set(addresses.map(address => address.trim()).filter(Boolean))];
  const known = (await googleDriveMatrix(unique, departure)) || new Map<string, number>();
  const source = known.size ? 'google' : 'estimate';
  const pending = new Map<string, Promise<number | null>>();

  const lookup: DriveTimeLookup = async (origin, destination) => {
    if (origin.trim().toLowerCase() === destination.trim().toLowerCase()) return 0;
    const key = pairKey(origin, destination);
    if (known.has(key)) return known.get(key)!;
    if (!pending.has(key)) {
      pending.set(key, estimateDriveMinutes(origin, destination).then(minutes => {
        if (minutes !== null) known.set(key, minutes);
        return minutes;
      }));
    }
    return pending.get(key)!;
  };

  return { lookup, source };
}
