import { mapTileUrls, type MapConfig } from './geocoding';
import { gcj02ToWgs84, wgs84ToGcj02 } from './coordinates';

/**
 * Reusable slippy-map surface shared by the location picker modal and the
 * journal map view. Renders tiles for the active provider (OSM / Mapbox /
 * Amap), handles drag-pan and wheel-zoom, and positions DOM markers.
 *
 * Coordinates passed in and out are always WGS-84; conversion to the tile
 * provider's coordinate system (GCJ-02 for Amap) happens inside.
 */

const TILE = 256;
export const MAP_MIN_ZOOM = 2;
export const MAP_MAX_ZOOM = 18;
const DEFAULT_CENTER = { lat: 31.2304, lon: 121.4737 };

export interface MapMarker {
	id: string;
	lat: number;
	lon: number;
	/** Element positioned at the marker location (must be absolutely positioned). */
	element: HTMLElement;
}

export interface MapSurfaceOptions {
	container: HTMLElement;
	config: MapConfig;
	center?: { lat: number; lon: number };
	zoom?: number;
	minZoom?: number;
	maxZoom?: number;
	/** Called on a click (not a drag) at the given WGS-84 position. */
	onClick?: (lat: number, lon: number, event: PointerEvent) => void;
	/** Called after the user pans or zooms the map. */
	onUserInteract?: () => void;
}

function clamp(value: number, min: number, max: number): number {
	return Math.max(min, Math.min(max, value));
}

function lonToWorldX(lon: number, zoom: number): number {
	return ((lon + 180) / 360) * TILE * Math.pow(2, zoom);
}

function latToWorldY(lat: number, zoom: number): number {
	const rad = (clamp(lat, -85, 85) * Math.PI) / 180;
	return ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * TILE * Math.pow(2, zoom);
}

function worldXToLon(x: number, zoom: number): number {
	return (x / (TILE * Math.pow(2, zoom))) * 360 - 180;
}

function worldYToLat(y: number, zoom: number): number {
	return (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / (TILE * Math.pow(2, zoom))))) * 180) / Math.PI;
}

export class MapSurface {
	private readonly container: HTMLElement;
	private readonly config: MapConfig;
	private readonly markerLayer: HTMLElement;
	private readonly abort = new AbortController();
	private readonly tileEls = new Map<string, HTMLImageElement>();
	private readonly failedTiles = new Set<string>();
	private markers: MapMarker[] = [];
	private zoom: number;
	private center = { x: 0, y: 0 };
	private readonly minZoom: number;
	private readonly maxZoom: number;
	private readonly onClick?: MapSurfaceOptions['onClick'];
	private readonly onUserInteract?: () => void;
	private resizeObserver: ResizeObserver | null = null;
	private tilesFailed = false;
	private dragging = false;
	private destroyed = false;

	constructor(options: MapSurfaceOptions) {
		this.container = options.container;
		this.config = options.config;
		this.minZoom = options.minZoom ?? MAP_MIN_ZOOM;
		this.maxZoom = options.maxZoom ?? MAP_MAX_ZOOM;
		this.zoom = clamp(options.zoom ?? 12, this.minZoom, this.maxZoom);
		this.onClick = options.onClick;
		this.onUserInteract = options.onUserInteract;

		this.container.classList.add('aj-map-canvas');
		this.markerLayer = document.createElement('div');
		this.markerLayer.className = 'aj-map-marker-layer';
		this.container.appendChild(this.markerLayer);

		this.attachEvents();
		this.setCenter((options.center ?? DEFAULT_CENTER).lat, (options.center ?? DEFAULT_CENTER).lon, this.zoom);

		this.resizeObserver = new ResizeObserver(() => {
			if (!this.destroyed) this.render();
		});
		this.resizeObserver.observe(this.container);
	}

	// ---------------------------------------------------------------- coords

	private toTileCoords(lat: number, lon: number): { lat: number; lon: number } {
		return this.config.provider === 'amap' ? wgs84ToGcj02(lat, lon) : { lat, lon };
	}

	private fromTileCoords(lat: number, lon: number): { lat: number; lon: number } {
		return this.config.provider === 'amap' ? gcj02ToWgs84(lat, lon) : { lat, lon };
	}

	private project(lat: number, lon: number, zoom: number): { x: number; y: number } {
		const tile = this.toTileCoords(lat, lon);
		return { x: lonToWorldX(tile.lon, zoom), y: latToWorldY(tile.lat, zoom) };
	}

	// ---------------------------------------------------------------- public

	getZoom(): number {
		return this.zoom;
	}

	getCenter(): { lat: number; lon: number } {
		const tile = {
			lat: worldYToLat(this.center.y, this.zoom),
			lon: worldXToLon(this.center.x, this.zoom),
		};
		return this.fromTileCoords(tile.lat, tile.lon);
	}

	setCenter(lat: number, lon: number, zoom?: number): void {
		if (zoom !== undefined) {
			const next = clamp(zoom, this.minZoom, this.maxZoom);
			if (next !== this.zoom) {
				this.zoom = next;
				this.resetTileFailures();
			}
		}
		const tile = this.toTileCoords(lat, lon);
		this.center = { x: lonToWorldX(tile.lon, this.zoom), y: latToWorldY(tile.lat, this.zoom) };
		this.render();
	}

	zoomBy(delta: number): void {
		const next = clamp(this.zoom + delta, this.minZoom, this.maxZoom);
		if (next === this.zoom) return;
		const factor = Math.pow(2, next - this.zoom);
		this.center = { x: this.center.x * factor, y: this.center.y * factor };
		this.zoom = next;
		this.resetTileFailures();
		this.render();
		this.onUserInteract?.();
	}

	/** Center and zoom so all WGS-84 points are visible with padding. */
	fitBounds(points: Array<{ lat: number; lon: number }>, padding = 56): void {
		if (points.length === 0) return;
		let minX = Infinity;
		let maxX = -Infinity;
		let minY = Infinity;
		let maxY = -Infinity;
		for (const point of points) {
			const projected = this.project(point.lat, point.lon, 0);
			minX = Math.min(minX, projected.x);
			maxX = Math.max(maxX, projected.x);
			minY = Math.min(minY, projected.y);
			maxY = Math.max(maxY, projected.y);
		}
		const spanX = maxX - minX;
		const spanY = maxY - minY;
		const width = Math.max(this.container.clientWidth || 600, 200);
		const height = Math.max(this.container.clientHeight || 420, 200);
		const usableWidth = Math.max(width - padding * 2, 40);
		const usableHeight = Math.max(height - padding * 2, 40);

		let zoom = 12;
		if (spanX > 0 || spanY > 0) {
			const scaleX = spanX > 0 ? usableWidth / spanX : Infinity;
			const scaleY = spanY > 0 ? usableHeight / spanY : Infinity;
			const scale = Math.min(scaleX, scaleY);
			zoom = clamp(Math.floor(Math.log2(Math.max(scale, Math.pow(2, this.minZoom)))), this.minZoom, Math.min(this.maxZoom, 14));
		}
		const factor = Math.pow(2, zoom);
		this.zoom = zoom;
		this.center = { x: ((minX + maxX) / 2) * factor, y: ((minY + maxY) / 2) * factor };
		this.resetTileFailures();
		this.render();
	}

	setMarkers(markers: MapMarker[]): void {
		this.markers = markers;
		this.markerLayer.replaceChildren();
		for (const marker of markers) this.markerLayer.appendChild(marker.element);
		this.positionMarkers();
	}

	destroy(): void {
		if (this.destroyed) return;
		this.destroyed = true;
		this.abort.abort();
		this.resizeObserver?.disconnect();
		this.resizeObserver = null;
		this.tileEls.clear();
		this.failedTiles.clear();
		this.markers = [];
		this.container.replaceChildren();
	}

	// --------------------------------------------------------------- internal

	private resetTileFailures(): void {
		this.tilesFailed = false;
		this.failedTiles.clear();
		this.container.classList.remove('is-offline');
	}

	private viewport(): { width: number; height: number } {
		return { width: this.container.clientWidth, height: this.container.clientHeight };
	}

	private positionMarkers(): void {
		if (this.destroyed) return;
		const { width, height } = this.viewport();
		const topLeftX = this.center.x - width / 2;
		const topLeftY = this.center.y - height / 2;
		for (const marker of this.markers) {
			const world = this.project(marker.lat, marker.lon, this.zoom);
			marker.element.style.left = `${world.x - topLeftX}px`;
			marker.element.style.top = `${world.y - topLeftY}px`;
		}
	}

	private render(): void {
		if (this.destroyed) return;
		const { width, height } = this.viewport();
		if (width <= 0 || height <= 0) return;

		const topLeftX = this.center.x - width / 2;
		const topLeftY = this.center.y - height / 2;
		this.container.classList.toggle('is-offline', this.tilesFailed);

		const firstTx = Math.floor(topLeftX / TILE);
		const lastTx = Math.floor((topLeftX + width) / TILE);
		const firstTy = Math.floor(topLeftY / TILE);
		const lastTy = Math.floor((topLeftY + height) / TILE);
		const maxTile = Math.pow(2, this.zoom);
		const needed = new Set<string>();

		for (let tx = firstTx; tx <= lastTx; tx++) {
			for (let ty = firstTy; ty <= lastTy; ty++) {
				if (ty < 0 || ty >= maxTile) continue;
				const wrappedX = ((tx % maxTile) + maxTile) % maxTile;
				const key = `${this.zoom}/${wrappedX}/${ty}`;
				needed.add(key);
				if (this.failedTiles.has(key)) continue;

				let img = this.tileEls.get(key);
				if (!img) {
					const element = document.createElement('img');
					element.className = 'aj-map-tile';
					element.alt = '';
					element.draggable = false;
					const urls = mapTileUrls(this.config, this.zoom, wrappedX, ty);
					let attempt = 0;
					const failTile = () => {
						attempt++;
						if (attempt < urls.length) {
							// Mirror failed: try the next keyless tile source.
							element.src = urls[attempt];
							return;
						}
						this.failedTiles.add(key);
						this.tilesFailed = true;
						this.container.classList.add('is-offline');
						element.remove();
						this.tileEls.delete(key);
					};
					element.addEventListener('error', failTile);
					element.src = urls[0];
					this.container.appendChild(element);
					this.tileEls.set(key, element);
					img = element;
				}
				img.style.left = `${tx * TILE - topLeftX}px`;
				img.style.top = `${ty * TILE - topLeftY}px`;
			}
		}

		// Drop tiles that scrolled out of view.
		for (const [key, img] of this.tileEls) {
			if (!needed.has(key)) {
				img.remove();
				this.tileEls.delete(key);
			}
		}

		this.positionMarkers();
	}

	private attachEvents(): void {
		const container = this.container;
		const signal = this.abort.signal;
		let startX = 0;
		let startY = 0;
		let startCenter = { x: 0, y: 0 };
		let moved = false;

		container.addEventListener('pointerdown', (event) => {
			if (event.button !== 0) return;
			const target = event.target as HTMLElement | null;
			if (target?.closest('.aj-map-marker, .aj-map-pin')) return;
			this.dragging = true;
			moved = false;
			startX = event.clientX;
			startY = event.clientY;
			startCenter = { ...this.center };
			try {
				container.setPointerCapture(event.pointerId);
			} catch {
				// Pointer capture is best-effort.
			}
		}, { signal });

		container.addEventListener('pointermove', (event) => {
			if (!this.dragging) return;
			const dx = event.clientX - startX;
			const dy = event.clientY - startY;
			if (Math.abs(dx) > 4 || Math.abs(dy) > 4) moved = true;
			if (!moved) return;
			this.center = { x: startCenter.x - dx, y: startCenter.y - dy };
			this.render();
		}, { signal });

		container.addEventListener('pointerup', (event) => {
			if (!this.dragging) return;
			this.dragging = false;
			try {
				container.releasePointerCapture(event.pointerId);
			} catch {
				// Ignore if capture was already released.
			}
			if (moved) {
				this.onUserInteract?.();
				return;
			}
			if (!this.onClick) return;
			const rect = container.getBoundingClientRect();
			const worldX = this.center.x - rect.width / 2 + (event.clientX - rect.left);
			const worldY = this.center.y - rect.height / 2 + (event.clientY - rect.top);
			const tileLat = worldYToLat(worldY, this.zoom);
			const tileLon = worldXToLon(worldX, this.zoom);
			const point = this.fromTileCoords(tileLat, tileLon);
			this.onClick(point.lat, point.lon, event);
		}, { signal });

		container.addEventListener('pointercancel', () => {
			this.dragging = false;
		}, { signal });

		container.addEventListener('wheel', (event) => {
			event.preventDefault();
			this.zoomBy(event.deltaY < 0 ? 1 : -1);
		}, { passive: false, signal });
	}
}
