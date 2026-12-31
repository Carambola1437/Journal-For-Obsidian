import { useCallback, useEffect, useRef, useState } from 'react';
import { App, TFile } from 'obsidian';
import { parseJournalNote, serializeJournalNote } from '../utils/noteFormat';
import type { MapConfig } from '../utils/geocoding';
import {
	coordinateKey,
	geocodePlaceName,
	getCachedPlaceName,
	parseCoordinateLocation,
	resolvePlaceName,
	setCachedPlaceName,
} from '../utils/placeNames';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export interface JournalDraft {
	frontmatter: Record<string, string>;
	title: string;
	date: string;
	weather: string;
	/** Stored value (coordinates preferred, legacy text kept as-is). */
	location: string;
	/** Human-readable place name shown in the location field. */
	locationName: string;
	images: string[];
	text: string;
}

const EMPTY_DRAFT: JournalDraft = {
	frontmatter: {},
	title: '',
	date: '',
	weather: '',
	location: '',
	locationName: '',
	images: [],
	text: '',
};

const AUTOSAVE_DELAY_MS = 600;
const SAVED_VISIBLE_MS = 1800;

function buildContent(draft: JournalDraft): string {
	return serializeJournalNote({
		frontmatter: {
			...draft.frontmatter,
			date: draft.date,
			weather: draft.weather,
			location: draft.location,
			title: draft.title,
		},
		images: draft.images,
		text: draft.text,
	});
}

function buildDraft(content: string): JournalDraft {
	const note = parseJournalNote(content);
	const storedLocation = note.frontmatter.location ?? '';
	const coords = parseCoordinateLocation(storedLocation);
	return {
		frontmatter: note.frontmatter,
		title: note.frontmatter.title ?? '',
		date: note.frontmatter.date ?? '',
		weather: note.frontmatter.weather ?? '',
		location: storedLocation,
		locationName: coords
			? (getCachedPlaceName(coordinateKey(coords.lat, coords.lon)) || storedLocation)
			: storedLocation,
		images: note.images,
		text: note.text,
	};
}

/**
 * Owns the journal draft lifecycle: loading a file, debounced serialized
 * autosave, place-name resolution and flushing pending edits on switch/close.
 */
export function useJournalDraft(app: App, file: TFile, mapConfig: MapConfig) {
	const [draft, setDraftState] = useState<JournalDraft>(EMPTY_DRAFT);
	const [status, setStatus] = useState<SaveStatus>('idle');
	const [resolvingLocation, setResolvingLocation] = useState(false);

	const draftRef = useRef<JournalDraft>(EMPTY_DRAFT);
	const loadedRef = useRef(false);
	const lastSavedRef = useRef('');
	const saveRevisionRef = useRef(0);
	const saveChainRef = useRef<Promise<void>>(Promise.resolve());
	const savedTimerRef = useRef<number | null>(null);
	const persistRef = useRef<() => Promise<void>>(async () => {});

	const patch = useCallback((changes: Partial<JournalDraft>) => {
		draftRef.current = { ...draftRef.current, ...changes };
		setDraftState(draftRef.current);
	}, []);

	const replace = useCallback((next: JournalDraft) => {
		draftRef.current = next;
		setDraftState(next);
	}, []);

	// Load whenever the file (or provider key) changes; flush the previous file first.
	useEffect(() => {
		let cancelled = false;
		loadedRef.current = false;
		setStatus('idle');

		void (async () => {
			try {
				const content = await app.vault.read(file);
				if (cancelled) return;
				const next = buildDraft(content);
				replace(next);
				// Compare future saves against the canonical serialization so merely
				// opening a note never rewrites its formatting.
				lastSavedRef.current = buildContent(next);
				loadedRef.current = true;

				const coords = parseCoordinateLocation(next.location);
				if (coords && next.locationName === next.location) {
					void resolvePlaceName(mapConfig, coords.lat, coords.lon).then((name) => {
						if (!cancelled && name && draftRef.current.location === next.location) {
							patch({ locationName: name });
						}
					});
				}
			} catch {
				// Never mark an unreadable file as loaded: autosave would overwrite it.
				loadedRef.current = false;
			}
		})();

		return () => {
			cancelled = true;
			// Flush pending edits while draftRef still belongs to this file.
			if (loadedRef.current) void persistRef.current();
			loadedRef.current = false;
		};
		// mapConfig fields are primitives; re-running only when they actually change.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [app, file, mapConfig.provider, mapConfig.apiKey, replace, patch]);

	const persist = useCallback(async () => {
		if (!loadedRef.current) return;
		const content = buildContent(draftRef.current);
		if (content === lastSavedRef.current) return;

		const revision = ++saveRevisionRef.current;
		setStatus('saving');
		saveChainRef.current = saveChainRef.current.then(async () => {
			if (revision !== saveRevisionRef.current) return;
			try {
				if (!app.vault.getAbstractFileByPath(file.path)) return;
				await app.vault.modify(file, content);
				lastSavedRef.current = content;
				if (revision === saveRevisionRef.current) {
					setStatus('saved');
					if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
					savedTimerRef.current = window.setTimeout(() => setStatus('idle'), SAVED_VISIBLE_MS);
				}
			} catch {
				if (revision === saveRevisionRef.current) setStatus('error');
			}
		});
		await saveChainRef.current;
	}, [app, file]);
	persistRef.current = persist;

	// Debounced autosave after any draft change.
	useEffect(() => {
		if (!loadedRef.current) return;
		const timer = window.setTimeout(() => void persist(), AUTOSAVE_DELAY_MS);
		return () => window.clearTimeout(timer);
	}, [draft, persist]);

	useEffect(() => () => {
		if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
		loadedRef.current = false;
	}, []);

	/** Commit a typed location name: coordinates if resolvable, otherwise keep as text. */
	const commitLocationName = useCallback(async (value: string) => {
		const name = value.trim();
		if (!name) {
			patch({ location: '', locationName: '' });
			return;
		}
		const current = draftRef.current;
		if (name === current.locationName) return;

		const coords = parseCoordinateLocation(name);
		if (coords) {
			const stored = `${coords.lat.toFixed(4)}, ${coords.lon.toFixed(4)}`;
			patch({ location: stored, locationName: stored });
			const resolved = await resolvePlaceName(mapConfig, coords.lat, coords.lon);
			if (resolved && draftRef.current.location === stored) patch({ locationName: resolved });
			return;
		}

		setResolvingLocation(true);
		try {
			const result = await geocodePlaceName(mapConfig, name);
			if (draftRef.current.locationName !== name) return;
			if (result) {
				patch({
					location: `${result.lat.toFixed(4)}, ${result.lon.toFixed(4)}`,
					locationName: name,
				});
			} else {
				patch({ location: name, locationName: name });
			}
		} finally {
			setResolvingLocation(false);
		}
	}, [mapConfig, patch]);

	/** Store a place picked from the map modal. */
	const applyLocation = useCallback((value: string, name?: string) => {
		const coords = parseCoordinateLocation(value);
		if (coords) {
			const key = coordinateKey(coords.lat, coords.lon);
			const stored = `${coords.lat.toFixed(4)}, ${coords.lon.toFixed(4)}`;
			const cached = name || getCachedPlaceName(key);
			if (name) setCachedPlaceName(key, name);
			patch({ location: stored, locationName: cached || value });
			if (!cached) {
				// Coordinates came without a name (e.g. a photo's EXIF GPS):
				// resolve the place name in the background, storing coordinates only.
				setResolvingLocation(true);
				void resolvePlaceName(mapConfig, coords.lat, coords.lon).then((resolved) => {
					if (resolved && draftRef.current.location === stored) patch({ locationName: resolved });
				}).finally(() => setResolvingLocation(false));
			}
		} else {
			patch({ location: value, locationName: name || value });
		}
	}, [mapConfig, patch]);

	return {
		draft,
		patch,
		status,
		resolvingLocation,
		commitLocationName,
		applyLocation,
	};
}
