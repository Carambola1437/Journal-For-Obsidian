import { App, Modal, Notice } from 'obsidian';
import { strings } from '../i18n';
import { mapAttribution, searchPlaces, type GeoResult, type MapConfig } from './geocoding';
import { geocodePlaceName, resolvePlaceName as lookupPlaceName } from './placeNames';
import { MapSurface } from './MapSurface';
import type { PhotoLocationOption } from './photoMetadata';

function parseCoordinates(text: string): { lat: number; lon: number } | null {
	const match = text.match(/(-?\d+(?:\.\d+)?)\s*[,，]\s*(-?\d+(?:\.\d+)?)/);
	if (!match) return null;
	const lat = Number(match[1]);
	const lon = Number(match[2]);
	if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
	return { lat, lon };
}

/**
 * Interactive map picker with worldwide place search.
 * Uses the configured provider (OSM, Mapbox or Amap). Clicking the map or a
 * search result drops a pin; the place name is filled in automatically.
 */
export class LocationMapModal extends Modal {
	private config: MapConfig;
	private initialText: string;
	private onPick: (value: string, name?: string) => void;
	private photoLocations: PhotoLocationOption[];

	private pin: { lat: number; lon: number } | null = null;
	private surface: MapSurface | null = null;
	private pinEl: HTMLElement | null = null;
	private nameInput: HTMLInputElement | null = null;
	private searchResults: HTMLElement | null = null;
	private abortController: AbortController | null = null;
	private reverseController: AbortController | null = null;
	private applyController: AbortController | null = null;
	private searchTimer: number | null = null;
	private closed = false;
	private photoOptionsEl: HTMLElement | null = null;
	private photoButtons: HTMLButtonElement[] = [];
	private photoToken = 0;
	private photoBusy = false;

	constructor(
		app: App,
		config: MapConfig,
		initialText: string,
		onPick: (value: string, name?: string) => void,
		photoLocations: PhotoLocationOption[] = []
	) {
		super(app);
		this.config = config;
		this.initialText = initialText;
		this.onPick = onPick;
		this.photoLocations = photoLocations;
	}

	onOpen(): void {
		this.setTitle(strings.entryEditor.pickLocation);
		this.contentEl.empty();
		this.contentEl.addClass('aj-map-modal');
		this.photoOptionsEl = null;
		this.photoButtons = [];
		this.photoToken = 0;
		this.photoBusy = false;

		const parsed = parseCoordinates(this.initialText);
		this.pin = parsed;

		// Worldwide place search
		const searchInput = this.contentEl.createEl('input', {
			type: 'text',
			placeholder: strings.entryEditor.searchPlaceholder,
			cls: 'aj-map-search-input',
		});
		searchInput.addEventListener('input', () => {
			if (this.searchTimer !== null) window.clearTimeout(this.searchTimer);
			const query = searchInput.value.trim();
			if (query.length < 2) {
				this.abortController?.abort();
				this.clearSearchResults();
				return;
			}
			this.searchTimer = window.setTimeout(() => void this.runSearch(query), 400);
		});
		this.searchResults = this.contentEl.createDiv({ cls: 'aj-map-search-results' });

		// Shortcuts from the location metadata of photos already in this entry
		// (EXIF GPS, or the ImageDescription place name). Each option shows the
		// photo's own thumbnail. Nothing is applied until the user picks one.
		if (this.photoLocations.length > 0) {
			const photoOptions = this.contentEl.createDiv({ cls: 'aj-map-photo-options' });
			this.photoOptionsEl = photoOptions;
			photoOptions.createDiv({ cls: 'aj-map-photo-options-title', text: strings.entryEditor.photoLocationsTitle });
			const row = photoOptions.createDiv({ cls: 'aj-map-photo-row' });
			for (const option of this.photoLocations) {
				const label = option.place || option.name;
				const button = row.createEl('button', {
					type: 'button',
					cls: 'aj-map-photo-option',
				});
				this.photoButtons.push(button);
				button.title = strings.entryEditor.usePhotoLocation(label);
				button.setAttribute('aria-label', button.title);
				const thumbWrap = button.createSpan({ cls: 'aj-map-photo-thumb-wrap' });
				if (option.url) {
					const img = thumbWrap.createEl('img', {
						cls: 'aj-map-photo-thumb',
						attr: { src: option.url, alt: '' },
					});
					img.loading = 'lazy';
					img.draggable = false;
				} else {
					thumbWrap.createSpan({ cls: 'aj-map-photo-placeholder', text: '📍' });
				}
				thumbWrap.createSpan({ cls: 'aj-map-photo-pin', text: '📍' });
				button.createSpan({ cls: 'aj-map-photo-caption', text: label });
				button.addEventListener('click', () => {
					void this.pickPhotoLocation(option);
				});
			}
		}

		const toolbar = this.contentEl.createDiv({ cls: 'aj-map-toolbar' });
		this.nameInput = toolbar.createEl('input', {
			type: 'text',
			placeholder: strings.entryEditor.locationName,
			value: parsed ? '' : this.initialText,
			cls: 'aj-map-name-input',
		});

		const zoomControls = toolbar.createDiv({ cls: 'aj-map-zoom' });
		zoomControls.createEl('button', { text: '−', title: '-' }).addEventListener('click', () => this.surface?.zoomBy(-1));
		zoomControls.createEl('button', { text: '+', title: '+' }).addEventListener('click', () => this.surface?.zoomBy(1));

		const host = this.contentEl.createDiv({ cls: 'aj-map-canvas' });
		this.surface = new MapSurface({
			container: host,
			config: this.config,
			center: parsed ?? { lat: 31.2304, lon: 121.4737 },
			zoom: 12,
			onClick: (lat, lon) => {
				this.cancelPhotoPick();
				this.pin = { lat, lon };
				this.updatePin();
				void this.resolvePlaceName(lat, lon);
			},
		});

		this.pinEl = document.createElement('div');
		this.pinEl.className = 'aj-map-pin';
		this.pinEl.textContent = '📍';
		this.updatePin();

		const hint = this.contentEl.createDiv({ cls: 'aj-map-hint' });
		hint.createSpan({ text: strings.entryEditor.mapOfflineHint });
		hint.createEl('a', {
			text: mapAttribution(this.config),
			attr: { href: 'https://www.openstreetmap.org/copyright', target: '_blank', rel: 'noopener' },
		});

		const buttons = this.contentEl.createDiv({ cls: 'modal-button-container' });
		buttons
			.createEl('button', { text: strings.common.cancel })
			.addEventListener('click', () => this.close());
		buttons
			.createEl('button', { text: strings.entryEditor.applyLocation, cls: 'mod-cta' })
			.addEventListener('click', () => {
				if (this.photoBusy) return;
				const name = (this.nameInput?.value ?? '').trim();
				if (this.pin) {
					const pin = { lat: this.pin.lat, lon: this.pin.lon };
					const coords = `${pin.lat.toFixed(4)}, ${pin.lon.toFixed(4)}`;
					if (name) {
						this.onPick(coords, name);
						this.close();
						return;
					}
					// Resolve the map place name before applying, so the editor
					// never has to display raw coordinates as a place name.
					void this.applyPinWithResolvedName(pin, coords);
					return;
				}
				if (!name) {
					this.close();
					return;
				}
				void (async () => {
					this.applyController?.abort();
					const controller = new AbortController();
					this.applyController = controller;
					const coords = await geocodePlaceName(this.config, name, controller.signal);
					if (this.closed || controller.signal.aborted) return;
					if (coords) this.onPick(`${coords.lat.toFixed(4)}, ${coords.lon.toFixed(4)}`, coords.name);
					else this.onPick(name);
					this.close();
				})();
			});
	}

	private setPhotoBusy(busy: boolean): void {
		this.photoBusy = busy;
		this.photoOptionsEl?.classList.toggle('is-resolving', busy);
		for (const button of this.photoButtons) button.disabled = busy;
	}

	private cancelPhotoPick(): void {
		this.photoToken++;
		if (this.photoBusy) this.setPhotoBusy(false);
	}

	/**
	 * Apply the location stored in a photo's own metadata.
	 * - Photo with GPS: pin the coordinates, resolve the place name, then apply.
	 * - Photo with only a place name (ImageDescription): geocode the name to
	 *   coordinates when possible, otherwise keep the name as the place.
	 */
	private async pickPhotoLocation(option: PhotoLocationOption): Promise<void> {
		if (this.closed || this.photoBusy) return;
		this.reverseController?.abort();
		const controller = new AbortController();
		this.reverseController = controller;
		const token = ++this.photoToken;
		this.setPhotoBusy(true);

		if (option.lat !== undefined && option.lon !== undefined) {
			const pin = { lat: option.lat, lon: option.lon };
			this.pin = pin;
			this.surface?.setCenter(pin.lat, pin.lon, Math.max(this.surface.getZoom(), 14));
			this.updatePin();
			if (this.nameInput) {
				this.nameInput.value = '';
				this.nameInput.placeholder = strings.entryEditor.resolveLocation;
			}
			let name = '';
			try {
				name = await lookupPlaceName(this.config, pin.lat, pin.lon);
			} catch {
				name = '';
			}
			if (this.closed || token !== this.photoToken) return;
			this.setPhotoBusy(false);
			if (!name) {
				if (this.nameInput) {
					this.nameInput.placeholder = strings.entryEditor.locationName;
					this.nameInput.focus();
				}
				new Notice(strings.entryEditor.resolveLocationFailed);
				return;
			}
			if (this.nameInput) this.nameInput.value = name;
			this.onPick(`${pin.lat.toFixed(4)}, ${pin.lon.toFixed(4)}`, name);
			this.close();
			return;
		}

		const place = (option.place ?? '').trim();
		if (!place) {
			this.setPhotoBusy(false);
			return;
		}
		if (this.nameInput) {
			this.nameInput.value = place;
			this.nameInput.placeholder = strings.entryEditor.resolveLocation;
		}
		const coords = await geocodePlaceName(this.config, place, controller.signal);
		if (this.closed || token !== this.photoToken) return;
		this.setPhotoBusy(false);
		if (this.nameInput) this.nameInput.placeholder = strings.entryEditor.locationName;
		if (coords) {
			const pin = { lat: coords.lat, lon: coords.lon };
			this.pin = pin;
			this.surface?.setCenter(pin.lat, pin.lon, Math.max(this.surface.getZoom(), 12));
			this.updatePin();
			this.onPick(`${pin.lat.toFixed(4)}, ${pin.lon.toFixed(4)}`, place);
		} else {
			// Geocoding unavailable: keep the photo's place name as a text location.
			this.onPick(place);
		}
		this.close();
	}

	/** Apply a pin chosen on the map, resolving its place name first. */
	private async applyPinWithResolvedName(pin: { lat: number; lon: number }, coords: string): Promise<void> {
		if (this.closed || this.photoBusy) return;
		this.setPhotoBusy(true);
		const token = ++this.photoToken;
		if (this.nameInput) this.nameInput.placeholder = strings.entryEditor.resolveLocation;
		let name = '';
		try {
			name = await lookupPlaceName(this.config, pin.lat, pin.lon);
		} catch {
			name = '';
		}
		if (this.closed || token !== this.photoToken) return;
		this.setPhotoBusy(false);
		if (this.nameInput) this.nameInput.placeholder = strings.entryEditor.locationName;
		if (!name) {
			new Notice(strings.entryEditor.resolveLocationFailed);
			this.nameInput?.focus();
			return;
		}
		if (this.nameInput) this.nameInput.value = name;
		this.onPick(coords, name);
		this.close();
	}

	private updatePin(): void {
		if (!this.surface) return;
		this.surface.setMarkers(
			this.pin && this.pinEl
				? [{ id: 'pin', lat: this.pin.lat, lon: this.pin.lon, element: this.pinEl }]
				: []
		);
	}

	/** Fill the place-name field from the clicked map position. */
	private async resolvePlaceName(lat: number, lon: number): Promise<void> {
		this.reverseController?.abort();
		const controller = new AbortController();
		this.reverseController = controller;
		if (this.nameInput) this.nameInput.placeholder = strings.entryEditor.resolveLocation;
		try {
			const name = await lookupPlaceName(this.config, lat, lon);
			if (controller.signal.aborted || this.closed || !name) return;
			if (this.nameInput) this.nameInput.value = name;
		} catch {
			// Reverse lookup unavailable — the user can still type a place name.
		} finally {
			if (!controller.signal.aborted && this.nameInput) {
				this.nameInput.placeholder = strings.entryEditor.locationName;
			}
		}
	}

	private clearSearchResults(): void {
		this.searchResults?.empty();
		this.searchResults?.classList.remove('has-results');
	}

	private async runSearch(query: string): Promise<void> {
		this.abortController?.abort();
		const controller = new AbortController();
		this.abortController = controller;
		const resultsEl = this.searchResults;
		if (!resultsEl) return;

		resultsEl.empty();
		resultsEl.createDiv({ cls: 'aj-map-search-status', text: strings.entryEditor.searching });

		try {
			const results = await searchPlaces(this.config, query, controller.signal);
			if (controller.signal.aborted) return;
			resultsEl.empty();
			if (results.length === 0) {
				resultsEl.createDiv({ cls: 'aj-map-search-status', text: strings.entryEditor.noResults });
				return;
			}
			resultsEl.addClass('has-results');
			for (const result of results) {
				const item = resultsEl.createDiv({ cls: 'aj-map-search-item' });
				item.createDiv({ cls: 'aj-map-search-name', text: result.name });
				item.createDiv({ cls: 'aj-map-search-detail', text: result.detail });
				item.addEventListener('click', () => this.selectResult(result));
			}
		} catch (error) {
			if (controller.signal.aborted) return;
			resultsEl.empty();
			resultsEl.createDiv({ cls: 'aj-map-search-status', text: strings.entryEditor.searchFailed });
			new Notice(`${strings.entryEditor.searchFailed}: ${error instanceof Error ? error.message : ''}`);
		}
	}

	private selectResult(result: GeoResult): void {
		this.cancelPhotoPick();
		this.reverseController?.abort();
		this.pin = { lat: result.lat, lon: result.lon };
		this.surface?.setCenter(result.lat, result.lon, Math.max(this.surface.getZoom(), 12));
		this.updatePin();
		if (this.nameInput) this.nameInput.value = result.name;
		this.clearSearchResults();
	}

	onClose(): void {
		this.closed = true;
		this.photoToken++;
		this.photoBusy = false;
		this.photoButtons = [];
		this.photoOptionsEl = null;
		this.abortController?.abort();
		this.reverseController?.abort();
		this.applyController?.abort();
		if (this.searchTimer !== null) window.clearTimeout(this.searchTimer);
		this.surface?.destroy();
		this.surface = null;
		this.pinEl = null;
		this.contentEl.empty();
	}
}
