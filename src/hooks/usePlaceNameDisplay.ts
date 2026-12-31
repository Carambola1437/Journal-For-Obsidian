import { useEffect, useState } from 'react';
import { strings } from '../i18n';
import type { MapConfig } from '../utils/geocoding';
import { coordinateKey, getCachedPlaceName, parseCoordinateLocation, resolvePlaceName } from '../utils/placeNames';

/**
 * Convert a stored location (coordinates or plain text) into a display name.
 * Coordinate values are resolved via reverse geocoding and cached locally.
 */
export function usePlaceNameDisplay(location: string, config: MapConfig): string {
	const [display, setDisplay] = useState<string>(() => {
		const coords = parseCoordinateLocation(location);
		if (!coords) return location;
		return getCachedPlaceName(coordinateKey(coords.lat, coords.lon)) || '';
	});
	const [failed, setFailed] = useState(false);

	useEffect(() => {
		let cancelled = false;
		setFailed(false);
		const coords = parseCoordinateLocation(location);
		if (!coords) {
			setDisplay(location);
			return;
		}
		const key = coordinateKey(coords.lat, coords.lon);
		const cached = getCachedPlaceName(key);
		if (cached) {
			setDisplay(cached);
			return;
		}
		setDisplay('');
		void resolvePlaceName(config, coords.lat, coords.lon).then((name) => {
			if (cancelled) return;
			if (name) setDisplay(name);
			else setFailed(true);
		});
		return () => {
			cancelled = true;
		};
	}, [location, config.provider, config.apiKey]);

	return display || (failed ? strings.entryEditor.unknownPlace : '');
}
