import { useEffect, useState } from 'react';
import type { MapConfig } from '../utils/geocoding';
import { getCachedPlaceName, parseCoordinateLocation, resolvePlaceName } from '../utils/placeNames';

/**
 * Convert a stored location (coordinates or plain text) into a display name.
 * Coordinate values are resolved via reverse geocoding and cached locally.
 */
export function usePlaceNameDisplay(location: string, config: MapConfig): string {
	const [display, setDisplay] = useState<string>(() => {
		const coords = parseCoordinateLocation(location);
		if (!coords) return location;
		return getCachedPlaceName(`${coords.lat.toFixed(4)}, ${coords.lon.toFixed(4)}`) || location;
	});

	useEffect(() => {
		let cancelled = false;
		const coords = parseCoordinateLocation(location);
		if (!coords) {
			setDisplay(location);
			return;
		}
		const key = `${coords.lat.toFixed(4)}, ${coords.lon.toFixed(4)}`;
		const cached = getCachedPlaceName(key);
		if (cached) {
			setDisplay(cached);
			return;
		}
		setDisplay(location);
		void resolvePlaceName(config, coords.lat, coords.lon).then((name) => {
			if (!cancelled && name) setDisplay(name);
		});
		return () => {
			cancelled = true;
		};
	}, [location, config.provider, config.apiKey]);

	return display;
}
