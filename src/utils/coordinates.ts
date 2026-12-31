/**
 * Coordinate conversion between WGS-84 (OSM / Mapbox) and GCJ-02 (Amap / 高德).
 *
 * Journal entries always store WGS-84 coordinates so they stay consistent when
 * switching providers. Amap tiles and REST API use GCJ-02, so we convert at
 * the boundary.
 */

const PI = Math.PI;
const A = 6378245.0;
const EE = 0.00669342162296594323;

function outOfChina(lat: number, lon: number): boolean {
	return lon < 72.004 || lon > 137.8347 || lat < 0.8293 || lat > 55.8271;
}

function transformLat(x: number, y: number): number {
	let ret = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
	ret += ((20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0) / 3.0;
	ret += ((20.0 * Math.sin(y * PI) + 40.0 * Math.sin((y / 3.0) * PI)) * 2.0) / 3.0;
	ret += ((160.0 * Math.sin((y / 12.0) * PI) + 320 * Math.sin((y * PI) / 30.0)) * 2.0) / 3.0;
	return ret;
}

function transformLon(x: number, y: number): number {
	let ret = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
	ret += ((20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0) / 3.0;
	ret += ((20.0 * Math.sin(x * PI) + 40.0 * Math.sin((x / 3.0) * PI)) * 2.0) / 3.0;
	ret += ((150.0 * Math.sin((x / 12.0) * PI) + 300.0 * Math.sin((x / 30.0) * PI)) * 2.0) / 3.0;
	return ret;
}

/** WGS-84 → GCJ-02 (outside China returns unchanged). */
export function wgs84ToGcj02(lat: number, lon: number): { lat: number; lon: number } {
	if (outOfChina(lat, lon)) return { lat, lon };
	let dLat = transformLat(lon - 105.0, lat - 35.0);
	let dLon = transformLon(lon - 105.0, lat - 35.0);
	const radLat = (lat / 180.0) * PI;
	let magic = Math.sin(radLat);
	magic = 1 - EE * magic * magic;
	const sqrtMagic = Math.sqrt(magic);
	dLat = (dLat * 180.0) / (((A * (1 - EE)) / (magic * sqrtMagic)) * PI);
	dLon = (dLon * 180.0) / ((A / sqrtMagic) * Math.cos(radLat) * PI);
	return { lat: lat + dLat, lon: lon + dLon };
}

/** GCJ-02 → WGS-84 (iterative inverse; outside China returns unchanged). */
export function gcj02ToWgs84(lat: number, lon: number): { lat: number; lon: number } {
	if (outOfChina(lat, lon)) return { lat, lon };
	let wgsLat = lat;
	let wgsLon = lon;
	for (let i = 0; i < 3; i++) {
		const converted = wgs84ToGcj02(wgsLat, wgsLon);
		wgsLat -= converted.lat - lat;
		wgsLon -= converted.lon - lon;
	}
	return { lat: wgsLat, lon: wgsLon };
}
