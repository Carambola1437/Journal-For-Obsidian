/**
 * Location is stored as coordinates in the Markdown frontmatter, but shown as
 * a human-readable place name everywhere in the UI.
 *
 * Resolved names are cached in localStorage so the home feed renders names
 * without repeated network requests.
 */
import { reverseGeocode, searchPlaces, type MapConfig, type MapProvider } from './geocoding';
import type { JournalPluginSettings } from '../settings';

const CACHE_KEY = 'apple-journal-place-names';
const MAX_CACHE = 500;
const NOMINATIM_MIN_INTERVAL_MS = 1100;
const REVERSE_TIMEOUT_MS = 6000;
const NOMINATIM_TIMEOUT_MS = 12000;
const RETRY_DELAY_MS = 350;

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
	const value = loadCache().get(key);
	if (!value) return undefined;
	const trimmed = value.trim();
	// Never let a raw coordinate pair leak into the UI as a place name.
	if (!trimmed || isCoordinateLocation(trimmed)) return undefined;
	return trimmed;
}

export function setCachedPlaceName(key: string, name: string): void {
	const cache = loadCache();
	const trimmed = name.trim();
	if (!trimmed || isCoordinateLocation(trimmed)) {
		cache.delete(key);
		saveCache();
		return;
	}
	cache.delete(key);
	cache.set(key, trimmed);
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

/** The provider that will actually be queried (falls back to OSM without a key). */
function effectiveProvider(config: MapConfig): MapProvider {
	const key = config.apiKey.trim();
	if (config.provider === 'amap' && key) return 'amap';
	if (config.provider === 'mapbox' && key) return 'mapbox';
	return 'osm';
}

function delay(ms: number): Promise<void> {
	return new Promise((resolve) => globalThis.setTimeout(resolve, ms));
}

async function reverseWithTimeout(config: MapConfig, lat: number, lon: number, timeoutMs: number): Promise<string> {
	const controller = new AbortController();
	const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
	try {
		return await reverseGeocode(config, lat, lon, controller.signal);
	} finally {
		globalThis.clearTimeout(timer);
	}
}

async function reverseWithRetry(config: MapConfig, provider: MapProvider, lat: number, lon: number): Promise<string> {
	const timeout = provider === 'osm' ? NOMINATIM_TIMEOUT_MS : REVERSE_TIMEOUT_MS;
	try {
		return await reverseWithTimeout(config, lat, lon, timeout);
	} catch (error) {
		// OSM/Nominatim has a strict 1 req/s policy; don't retry it immediately.
		// API/key errors are deterministic; only network failures and timeouts are retried.
		const retryable = error instanceof TypeError || (error as { name?: string } | null)?.name === 'AbortError';
		if (provider === 'osm' || !retryable) throw error;
		await delay(RETRY_DELAY_MS);
		return reverseWithTimeout(config, lat, lon, timeout);
	}
}

// Serialize only Nominatim requests (1 req/s policy); Amap/Mapbox can run immediately.
let nominatimQueue: Promise<unknown> = Promise.resolve();
let lastNominatimAt = 0;
function enqueueNominatim<T>(task: () => Promise<T>): Promise<T> {
	const run = nominatimQueue.then(async () => {
		const gap = NOMINATIM_MIN_INTERVAL_MS - (Date.now() - lastNominatimAt);
		if (gap > 0) await delay(gap);
		lastNominatimAt = Date.now();
		return task();
	});
	nominatimQueue = run.catch(() => {});
	return run;
}

const inFlight = new Map<string, Promise<string>>();

/** Resolve a place name for coordinates, using the cache first. */
export async function resolvePlaceName(
	config: MapConfig,
	lat: number,
	lon: number
): Promise<string> {
	const key = coordinateKey(lat, lon);
	const cached = getCachedPlaceName(key);
	if (cached) return cached;
	const existing = inFlight.get(key);
	if (existing) return existing;

	const provider = effectiveProvider(config);
	const task = (async () => {
		try {
			const lookup = () => reverseWithRetry(config, provider, lat, lon);
			const name = provider === 'osm' ? await enqueueNominatim(lookup) : await lookup();
			if (!name) return '';
			setCachedPlaceName(key, name);
			return name;
		} catch {
			return '';
		}
	})();
	inFlight.set(key, task);
	void task.finally(() => {
		if (inFlight.get(key) === task) inFlight.delete(key);
	});
	return task;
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
