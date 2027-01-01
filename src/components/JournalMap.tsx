import React, { useEffect, useMemo, useRef, useState } from 'react';
import { strings } from '../i18n';
import { useJournalData } from '../context/JournalDataContext';
import { lastOpenedFilePathRef, useJournalView } from '../context/JournalViewContext';
import type { JournalEntry } from '../utils/utils';
import { openEntry } from '../utils/openEntry';
import { mapConfigFromSettings, coordinateKey, parseCoordinateLocation } from '../utils/placeNames';
import { mapAttribution } from '../utils/geocoding';
import { MapSurface, type MapMarker } from '../utils/MapSurface';
import { usePlaceNameDisplay } from '../hooks/usePlaceNameDisplay';
import { Icon } from './ui/Icon';
import { openImageLightbox } from '../utils/imageLightbox';

interface MapCluster {
	key: string;
	lat: number;
	lon: number;
	entries: JournalEntry[];
}

/** Build place clusters from entries whose `location` holds coordinates. */
function buildClusters(entries: JournalEntry[]): MapCluster[] {
	const clusters = new Map<string, MapCluster>();
	for (const entry of entries) {
		if (!entry.location) continue;
		const coords = parseCoordinateLocation(entry.location);
		if (!coords) continue;
		const key = coordinateKey(coords.lat, coords.lon);
		let cluster = clusters.get(key);
		if (!cluster) {
			cluster = { key, lat: coords.lat, lon: coords.lon, entries: [] };
			clusters.set(key, cluster);
		}
		cluster.entries.push(entry);
	}
	return Array.from(clusters.values());
}

interface MapPopupItemProps {
	entry: JournalEntry;
	onOpen: () => void;
}

const MapPopupItem: React.FC<MapPopupItemProps> = ({ entry, onOpen }) => {
	const { plugin } = useJournalView();
	const mapConfig = mapConfigFromSettings(plugin?.settings);
	const placeName = usePlaceNameDisplay(entry.location || '', mapConfig);
	const thumb = entry.images[0]?.url;

	return (
		<button type="button" className="aj-map-popup-item" onClick={onOpen}>
			{thumb
				? (
					<img
						className="aj-map-popup-thumb"
						src={thumb}
						alt=""
						loading="lazy"
						onClick={(event) => {
							event.preventDefault();
							event.stopPropagation();
							openImageLightbox(thumb, entry.images[0]?.altText || entry.images[0]?.name || entry.title, event.currentTarget);
						}}
					/>
				)
				: <span className="aj-map-popup-thumb aj-map-popup-thumb-empty"><Icon name="book" size={17} /></span>}
			<span className="aj-map-popup-text">
				<span className="aj-map-popup-title">{entry.title || entry.file.basename}</span>
				<span className="aj-map-popup-meta">
					{strings.formatDate(entry.date)}
					{placeName ? ` · ${placeName}` : ''}
				</span>
			</span>
			<span className="aj-map-popup-open"><Icon name="chevron-right" size={16} /></span>
		</button>
	);
};

/**
 * Map view: every journal entry that has stored coordinates becomes a pin
 * (entries sharing a place are grouped). Clicking a pin shows a preview list
 * whose rows open the entry in the configured editor.
 */
export const JournalMap: React.FC = () => {
	const { app, plugin } = useJournalView();
	const { entries } = useJournalData();
	const [selectedKey, setSelectedKey] = useState<string | null>(null);
	const hostRef = useRef<HTMLDivElement>(null);
	const surfaceRef = useRef<MapSurface | null>(null);
	const fittedRef = useRef(false);

	const mapConfig = mapConfigFromSettings(plugin?.settings);
	const clusters = useMemo(() => buildClusters(entries), [entries]);
	const locatedEntries = useMemo(
		() => clusters.reduce((sum, cluster) => sum + cluster.entries.length, 0),
		[clusters]
	);
	const missingCount = entries.length - locatedEntries;

	// Create the surface once per provider configuration.
	useEffect(() => {
		const host = hostRef.current;
		if (!host) return;
		const surface = new MapSurface({
			container: host,
			config: { provider: mapConfig.provider, apiKey: mapConfig.apiKey },
			zoom: 12,
			onClick: () => setSelectedKey(null),
		});
		surfaceRef.current = surface;
		fittedRef.current = false;
		return () => {
			surface.destroy();
			surfaceRef.current = null;
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [mapConfig.provider, mapConfig.apiKey]);

	// Sync markers with clusters; fit the view once when places first arrive.
	useEffect(() => {
		const surface = surfaceRef.current;
		if (!surface) return;

		const markers: MapMarker[] = clusters.map((cluster) => {
			const element = document.createElement('button');
			element.type = 'button';
			element.className = `aj-map-marker${selectedKey === cluster.key ? ' is-selected' : ''}`;
			const first = cluster.entries[0];
			const thumb = first.images[0]?.url;
			if (thumb) {
				const img = document.createElement('img');
				img.src = thumb;
				img.alt = '';
				img.loading = 'lazy';
				img.draggable = false;
				element.appendChild(img);
				element.classList.add('has-thumb');
			} else {
				const dot = document.createElement('span');
				dot.className = 'aj-map-marker-dot';
				element.appendChild(dot);
			}
			if (cluster.entries.length > 1) {
				const badge = document.createElement('span');
				badge.className = 'aj-map-marker-count';
				badge.textContent = String(cluster.entries.length);
				element.appendChild(badge);
			}
			const label = cluster.entries
				.map((entry) => entry.title || entry.file.basename)
				.join(' · ');
			element.title = label;
			element.setAttribute('aria-label', label);
			element.addEventListener('click', (event) => {
				event.stopPropagation();
				setSelectedKey((previous) => (previous === cluster.key ? null : cluster.key));
			});
			return { id: cluster.key, lat: cluster.lat, lon: cluster.lon, element };
		});
		surface.setMarkers(markers);

		if (!fittedRef.current && clusters.length > 0) {
			fittedRef.current = true;
			surface.fitBounds(clusters.map((cluster) => ({ lat: cluster.lat, lon: cluster.lon })));
		}
	}, [clusters, selectedKey, mapConfig.provider, mapConfig.apiKey]);

	const selectedCluster = selectedKey
		? clusters.find((cluster) => cluster.key === selectedKey) ?? null
		: null;

	const handleOpen = (entry: JournalEntry) => {
		lastOpenedFilePathRef.current = entry.file.path;
		void openEntry(app, entry.file, plugin?.settings);
	};

	const fitAll = () => {
		surfaceRef.current?.fitBounds(clusters.map((cluster) => ({ lat: cluster.lat, lon: cluster.lon })));
	};

	return (
		<section className="aj-journal-map">
			<div className="aj-map-shell">
				<div ref={hostRef} className="aj-map-surface" aria-label={strings.view.mapMode} role="application" />

				{clusters.length > 0 && (
					<div className="aj-map-topline">
						<span className="aj-map-badge">
							<Icon name="pin" size={13} />
							{strings.mapView.locatedCount(clusters.length)}
						</span>
						{missingCount > 0 && (
							<span className="aj-map-badge is-muted">
								{strings.mapView.missingCount(missingCount)}
							</span>
						)}
					</div>
				)}

				{clusters.length > 0 && (
					<div className="aj-map-controls">
						<button
							type="button"
							title={strings.mapView.zoomIn}
							aria-label={strings.mapView.zoomIn}
							onClick={() => surfaceRef.current?.zoomBy(1)}
						>
							<Icon name="plus" size={17} />
						</button>
						<button
							type="button"
							title={strings.mapView.zoomOut}
							aria-label={strings.mapView.zoomOut}
							onClick={() => surfaceRef.current?.zoomBy(-1)}
						>
							<Icon name="minus" size={17} />
						</button>
						<button
							type="button"
							title={strings.mapView.recenter}
							aria-label={strings.mapView.recenter}
							onClick={fitAll}
						>
							<Icon name="crosshair" size={17} />
						</button>
					</div>
				)}

				{clusters.length === 0 && (
					<div className="aj-map-empty">
						<span className="aj-map-empty-icon"><Icon name="map" size={26} /></span>
						<h2>{strings.mapView.emptyTitle}</h2>
						<p>{strings.mapView.emptyHint}</p>
					</div>
				)}

				{selectedCluster && (
					<div className="aj-map-popup" role="dialog" aria-label={strings.mapView.entriesHere(selectedCluster.entries.length)}>
						<div className="aj-map-popup-head">
							<span>{strings.mapView.entriesHere(selectedCluster.entries.length)}</span>
							<button
								type="button"
								className="aj-map-popup-close"
								aria-label={strings.common.close}
								title={strings.common.close}
								onClick={() => setSelectedKey(null)}
							>
								<Icon name="x" size={15} />
							</button>
						</div>
						<div className="aj-map-popup-list">
							{selectedCluster.entries.map((entry) => (
								<MapPopupItem
									key={entry.file.path}
									entry={entry}
									onOpen={() => handleOpen(entry)}
								/>
							))}
						</div>
					</div>
				)}

				<span className="aj-map-credit">{mapAttribution(mapConfig)}</span>
			</div>

			{clusters.length > 0 && (
				<p className="aj-map-help">
					<Icon name="map" size={14} />
					{strings.mapView.hint}
				</p>
			)}
		</section>
	);
};
