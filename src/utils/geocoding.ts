/**
 * Map tiles and worldwide place search.
 *
 * - `osm`: free OpenStreetMap tiles + Nominatim geocoding, no key needed.
 * - `mapbox`: Mapbox tiles + Mapbox Geocoding API, requires an access token.
 * - `amap`: Amap (高德地图) tiles + Amap Web Service API, requires a Web服务 key.
 *
 * Search results are localized to the current Obsidian interface language.
 */
import { getCurrentLanguage } from '../i18n';
import { gcj02ToWgs84, wgs84ToGcj02 } from './coordinates';

export type MapProvider = 'osm' | 'mapbox' | 'amap';

export interface MapConfig {
	provider: MapProvider;
	apiKey: string;
}

export interface GeoResult {
	name: string;
	detail: string;
	lat: number;
	lon: number;
}

/** Keep a readable place name (up to 3 address segments) rather than a long address. */
function shortPlaceName(name: string, maxParts = 3): string {
	const parts = name.split(/[,，、]/).map((p) => p.trim()).filter(Boolean);
	return parts.slice(0, maxParts).join(', ');
}

/** Amap sometimes returns `[]` for empty address parts (e.g. city in municipalities). */
function textValue(value: unknown): string {
	if (typeof value === 'string') return value.trim();
	if (Array.isArray(value)) {
		return value
			.filter((item): item is string => typeof item === 'string')
			.map((item) => item.trim())
			.filter(Boolean)
			.join(' ');
	}
	return '';
}

/** Turn Amap's full formatted address into a concise place name. */
function conciseAmapAddress(address: string, comp?: Record<string, unknown>): string {
	const raw = address.trim();
	if (!raw) return '';
	const province = textValue(comp?.province);
	const city = textValue(comp?.city);
	const prefixes = [province + city, province, city].filter((prefix) => prefix.length > 0);
	for (const prefix of prefixes) {
		if (raw.startsWith(prefix) && raw.length > prefix.length) {
			return raw.slice(prefix.length).trim();
		}
	}
	return raw;
}

/** Look up a human-readable place name for a WGS-84 coordinate. */
export async function reverseGeocode(
	config: MapConfig,
	lat: number,
	lon: number,
	signal?: AbortSignal
): Promise<string> {
	const lang = currentGeoLanguage();
	const key = config.apiKey.trim();

	if (config.provider === 'amap' && key) {
		const gcj = wgs84ToGcj02(lat, lon);
		const params = new URLSearchParams({
			location: `${gcj.lon.toFixed(6)},${gcj.lat.toFixed(6)}`,
			key,
			extensions: 'all',
			output: 'JSON',
			radius: '500',
			roadlevel: '0',
		});
		const response = await fetch(`https://restapi.amap.com/v3/geocode/regeo?${params.toString()}`, { signal });
		if (!response.ok) throw new Error(`Amap regeo failed: ${response.status}`);
		const data = await response.json() as {
			status?: string;
			info?: string;
			regeocode?: {
				formatted_address?: string;
				addressComponent?: Record<string, unknown>;
				pois?: Array<{ name?: unknown; distance?: unknown }>;
			};
		};
		if (data.status !== '1') throw new Error(`Amap: ${data.info || 'unknown error'}`);
		const regeo = data.regeocode;
		const comp = regeo?.addressComponent;
		const pois = regeo && Array.isArray(regeo.pois) ? regeo.pois : [];
		const nearest = pois
			.map((poi) => ({ name: textValue(poi.name), distance: Number(poi.distance) }))
			.filter((poi) => poi.name !== '' && Number.isFinite(poi.distance))
			.sort((a, b) => a.distance - b.distance)[0];
		// Use the actual place shown on the map when it is right at the point.
		if (nearest && nearest.distance <= 80) return nearest.name;
		const formatted = textValue(regeo?.formatted_address);
		if (formatted) {
			const concise = conciseAmapAddress(formatted, comp);
			if (concise) return concise;
		}
		if (comp) {
			const parts = [comp.province, comp.city, comp.district, comp.township]
				.map(textValue)
				.filter((p): p is string => p !== '')
				.filter((p, i, arr) => arr.indexOf(p) === i);
			if (parts.length) return parts.join(' ');
		}
		if (nearest) return nearest.name;
		return shortPlaceName(formatted, 4);
	}

	if (config.provider === 'mapbox' && key) {
		const params = new URLSearchParams({
			limit: '1',
			language: lang.mapbox,
			access_token: key,
		});
		if (lang.worldview) params.set('worldview', lang.worldview);
		const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${lon},${lat}.json?${params.toString()}`;
		const response = await fetch(url, { signal });
		if (!response.ok) throw new Error(`Mapbox reverse geocoding failed: ${response.status}`);
		const data = await response.json() as { features?: Array<{ place_name: string }> };
		return shortPlaceName(data.features?.[0]?.place_name || '');
	}

	// Nominatim reverse geocoding
	const params = new URLSearchParams({
		format: 'jsonv2',
		lat: String(lat),
		lon: String(lon),
		zoom: '16',
		'accept-language': lang.nominatim,
	});
	const response = await fetch(`https://nominatim.openstreetmap.org/reverse?${params.toString()}`, { signal });
	if (!response.ok) throw new Error(`Nominatim reverse geocoding failed: ${response.status}`);
	const data = await response.json() as { name?: string; display_name?: string };
	if (data.name) return shortPlaceName(data.name);
	return shortPlaceName(data.display_name || '');
}

interface GeoLanguage {
	mapbox: string;
	nominatim: string;
	worldview?: string;
}

const GEO_LANGUAGES: Record<string, GeoLanguage> = {
	en: { mapbox: 'en', nominatim: 'en' },
	zh: { mapbox: 'zh_Hans', nominatim: 'zh-CN', worldview: 'cn' },
	'zh-cn': { mapbox: 'zh_Hans', nominatim: 'zh-CN', worldview: 'cn' },
	'zh-tw': { mapbox: 'zh_TW', nominatim: 'zh-TW', worldview: 'cn' },
	ja: { mapbox: 'ja', nominatim: 'ja', worldview: 'jp' },
	fr: { mapbox: 'fr', nominatim: 'fr' },
	de: { mapbox: 'de', nominatim: 'de' },
	es: { mapbox: 'es', nominatim: 'es' },
	ko: { mapbox: 'ko', nominatim: 'ko' },
	pt: { mapbox: 'pt', nominatim: 'pt' },
	ru: { mapbox: 'ru', nominatim: 'ru' },
	it: { mapbox: 'it', nominatim: 'it' },
	nl: { mapbox: 'nl', nominatim: 'nl' },
	pl: { mapbox: 'pl', nominatim: 'pl' },
	tr: { mapbox: 'tr', nominatim: 'tr' },
	ar: { mapbox: 'ar', nominatim: 'ar' },
	id: { mapbox: 'id', nominatim: 'id' },
	vi: { mapbox: 'vi', nominatim: 'vi' },
	th: { mapbox: 'th', nominatim: 'th' },
	uk: { mapbox: 'uk', nominatim: 'uk' },
};

function currentGeoLanguage(): GeoLanguage {
	const raw = getCurrentLanguage().toLowerCase().replace('_', '-');
	return GEO_LANGUAGES[raw] ?? { mapbox: 'en', nominatim: 'en' };
}

export function mapTileUrl(config: MapConfig, z: number, x: number, y: number): string {
	if (config.provider === 'mapbox' && config.apiKey.trim()) {
		const key = encodeURIComponent(config.apiKey.trim());
		return `https://api.mapbox.com/styles/v1/mapbox/streets-v12/tiles/256/${z}/${x}/${y}@2x?access_token=${key}`;
	}
	if (config.provider === 'amap' && config.apiKey.trim()) {
		const server = (((x + y) % 4) + 4) % 4 + 1;
		return `https://webrd0${server}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x=${x}&y=${y}&z=${z}`;
	}
	// Standard OpenStreetMap tiles: free and keyless (CARTO's basemaps now
	// require an API key, so they cannot be used without one).
	return `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
}

export function mapAttribution(config: MapConfig): string {
	if (config.provider === 'mapbox' && config.apiKey.trim()) return '© Mapbox · © OpenStreetMap';
	if (config.provider === 'amap' && config.apiKey.trim()) return '© 高德地图 · AutoNavi';
	return '© OpenStreetMap contributors';
}

/** Search places worldwide using the configured provider, in Obsidian's language. */
export async function searchPlaces(
	config: MapConfig,
	query: string,
	signal?: AbortSignal
): Promise<GeoResult[]> {
	const q = query.trim();
	if (!q) return [];
	const lang = currentGeoLanguage();

	if (config.provider === 'amap' && config.apiKey.trim()) {
		const key = encodeURIComponent(config.apiKey.trim());
		const params = new URLSearchParams({
			keywords: q,
			key,
			offset: '6',
			page: '1',
			extensions: 'base',
			output: 'JSON',
		});
		const url = `https://restapi.amap.com/v3/place/text?${params.toString()}`;
		const response = await fetch(url, { signal });
		if (!response.ok) throw new Error(`Amap place search failed: ${response.status}`);
		const data = await response.json() as {
			status?: string;
			info?: string;
			pois?: Array<{
				name?: string;
				address?: string;
				cityname?: string;
				province?: string;
				location?: string;
			}>;
		};
		if (data.status !== '1') throw new Error(`Amap: ${data.info || 'unknown error'}`);
		return (data.pois ?? [])
			.filter((poi) => typeof poi.location === 'string' && poi.location.includes(','))
			.map((poi) => {
				const [lonStr, latStr] = poi.location!.split(',');
				const gcj = { lat: Number(latStr), lon: Number(lonStr) };
				const wgs = gcj02ToWgs84(gcj.lat, gcj.lon);
				const detail = [poi.province, poi.cityname, poi.address || poi.name]
					.filter(Boolean)
					.join(' ');
				return {
					name: poi.name || q,
					detail,
					lat: wgs.lat,
					lon: wgs.lon,
				};
			});
	}

	if (config.provider === 'mapbox' && config.apiKey.trim()) {
		const key = encodeURIComponent(config.apiKey.trim());
		const params = new URLSearchParams({
			limit: '6',
			autocomplete: 'true',
			language: lang.mapbox,
			access_token: key,
		});
		if (lang.worldview) params.set('worldview', lang.worldview);
		const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(q)}.json?${params.toString()}`;
		const response = await fetch(url, { signal });
		if (!response.ok) throw new Error(`Mapbox geocoding failed: ${response.status}`);
		const data = await response.json() as {
			features?: Array<{
				place_name: string;
				text?: string;
				center?: [number, number];
			}>;
		};
		return (data.features ?? [])
			.filter((f) => Array.isArray(f.center) && f.center.length >= 2)
			.map((f) => ({
				name: f.text || f.place_name,
				detail: f.place_name,
				lat: f.center![1],
				lon: f.center![0],
			}));
	}

	// Nominatim (OpenStreetMap) — free, worldwide, no API key.
	const params = new URLSearchParams({
		format: 'jsonv2',
		limit: '6',
		addressdetails: '1',
		'accept-language': lang.nominatim,
		q,
	});
	const url = `https://nominatim.openstreetmap.org/search?${params.toString()}`;
	const response = await fetch(url, { signal });
	if (!response.ok) throw new Error(`Nominatim geocoding failed: ${response.status}`);
	const data = await response.json() as Array<{
		display_name: string;
		name?: string;
		lat: string;
		lon: string;
	}>;
	return data.map((item) => {
		const parts = item.display_name.split(',').map((p) => p.trim());
		return {
			name: item.name || parts[0] || item.display_name,
			detail: item.display_name,
			lat: Number(item.lat),
			lon: Number(item.lon),
		};
	});
}
