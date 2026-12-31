/**
 * Location is stored as coordinates in the Markdown frontmatter, but shown as
 * a human-readable place name everywhere in the UI.
 *
 * Resolved names are cached in localStorage so the home feed renders names
 * without repeated network requests.
 */
import { reverseGeocode, searchPlaces, type MapConfig } from './geocoding';
import type { JournalPluginSettings } from '../settings';

const CACHE_KEY = 'apple-journal-place-names';
const MAX_CACHE = 500;

let memoryCache: Map<string, string> | null = null;

function loadCache(): Map<string, string> {
	if (memoryCache) return memoryCache;
	try {
		const raw = localStorage.getItem(CACHE_KEY);
		const parsed = raw ? JSON.parse(raw) as Record<string, string> : {};
		memoryCache = new Map(Object.entries(parsed));
	} catch {
		memoryCache = new Map();
	}
	return memoryCache;
}

function saveCache(): void {
	if (!memoryCache) return;
	try {
		const entries = Array.from(memoryCache.entries());
		const trimmed = entries.length > MAX_CACHE ? entries.slice(entries.length - MAX_CACHE) : entries;
		localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(trimmed)));
	} catch {
		// Ignore storage quota errors.
	}
}

/** Check whether a stored location value is a coordinate pair. */
export function isCoordinateLocation(value: string): boolean {
	return /^\s*-?\d+(?:\.\d+)?\s*[,，]\s*-?\d+(?:\.\d+)?\s*$/.test(value);
}

/** Parse a coordinate string into WGS-84 lat/lon. */
export function parseCoordinateLocation(value: string): { lat: number; lon: number } | null {
	const match = value.match(/^\s*(-?\d+(?:\.\d+)?)\s*[,，]\s*(-?\d+(?:\.\d+)?)\s*$/);
	if (!match) return null;
	const lat = Number(match[1]);
	const lon = Number(match[2]);
	if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
	return { lat, lon };
}

export function coordinateKey(lat: number, lon: number): string {
	return `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
}

export function getCachedPlaceName(key: string): string | undefined {
	return loadCache().get(key);
}

export function setCachedPlaceName(key: string, name: string): void {
	const cache = loadCache();
	cache.delete(key);
	cache.set(key, name);
	saveCache();
}

/** Build a MapConfig from plugin settings, choosing the active provider's key. */
export function mapConfigFromSettings(settings?: JournalPluginSettings | null): MapConfig {
	const provider = settings?.mapProvider === 'mapbox'
		? 'mapbox'
		: settings?.mapProvider === 'amap'
			? 'amap'
			: 'osm';
	const apiKey = provider === 'mapbox'
		? (settings?.mapboxApiKey ?? '')
		: provider === 'amap'
			? (settings?.amapApiKey ?? '')
			: '';
	return { provider, apiKey };
}

/** Resolve a place name for coordinates, using the cache first. */
export async function resolvePlaceName(
	config: MapConfig,
	lat: number,
	lon: number
): Promise<string> {
	const key = coordinateKey(lat, lon);
	const cached = getCachedPlaceName(key);
	if (cached) return cached;
	return enqueue(() => reverseGeocode(config, lat, lon).then((name) => {
		if (name) setCachedPlaceName(key, name);
		return name;
	}).catch(() => ''));
}

// Serialize reverse geocoding to respect Nominatim's 1 req/s policy and avoid bursts.
let queue: Promise<unknown> = Promise.resolve();
let lastRequestAt = 0;
function enqueue<T>(task: () => Promise<T>): Promise<T> {
	const run = queue.then(async () => {
		const gap = 1100 - (Date.now() - lastRequestAt);
		if (gap > 0) await new Promise((resolve) => window.setTimeout(resolve, gap));
		lastRequestAt = Date.now();
		return task();
	});
	queue = run.catch(() => {});
	return run;
}

/** Forward-geocode a typed place name into coordinates. */
export async function geocodePlaceName(
	config: MapConfig,
	name: string,
	signal?: AbortSignal
): Promise<{ lat: number; lon: number; name: string } | null> {
	try {
		const results = await searchPlaces(config, name, signal);
		if (signal?.aborted) return null;
		if (results.length === 0) return null;
		const first = results[0];
		setCachedPlaceName(coordinateKey(first.lat, first.lon), name);
		return { lat: first.lat, lon: first.lon, name };
	} catch {
		return null;
	}
}
