import { useCallback, useEffect, useRef, useState } from 'react';
import { App, Notice, TFile } from 'obsidian';
import { strings } from '../i18n';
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
	/** Audio attachment embeds (recordings), shown after the photos. */
	audio: string[];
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
	audio: [],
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
		audio: draft.audio,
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
			? (getCachedPlaceName(coordinateKey(coords.lat, coords.lon)) || '')
			: storedLocation,
		images: note.images,
		audio: note.audio,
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
	// Identifies the latest place-name lookup so stale responses cannot win.
	const locationRequestRef = useRef(0);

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
		const loadRequest = ++locationRequestRef.current;
		setResolvingLocation(false);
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
				if (coords && !next.locationName) {
					setResolvingLocation(true);
					void resolvePlaceName(mapConfig, coords.lat, coords.lon).then((name) => {
						if (
							!cancelled
							&& name
							&& draftRef.current.location === next.location
							&& draftRef.current.locationName === ''
						) {
							patch({ locationName: name });
						}
					}).finally(() => {
						if (!cancelled && loadRequest === locationRequestRef.current) {
							setResolvingLocation(false);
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
			locationRequestRef.current++;
			setResolvingLocation(false);
			patch({ location: '', locationName: '' });
			return;
		}
		const current = draftRef.current;
		if (name === current.locationName) return;

		const coords = parseCoordinateLocation(name);
		if (coords) {
			const stored = `${coords.lat.toFixed(4)}, ${coords.lon.toFixed(4)}`;
			const requestId = ++locationRequestRef.current;
			patch({ location: stored, locationName: '' });
			setResolvingLocation(true);
			const resolved = await resolvePlaceName(mapConfig, coords.lat, coords.lon);
			if (requestId === locationRequestRef.current) setResolvingLocation(false);
			if (
				resolved
				&& draftRef.current.location === stored
				&& draftRef.current.locationName === ''
			) {
				patch({ locationName: resolved });
			} else if (
				!resolved
				&& requestId === locationRequestRef.current
				&& draftRef.current.location === stored
				&& draftRef.current.locationName === ''
			) {
				new Notice(strings.entryEditor.resolveLocationFailed);
			}
			return;
		}

		const requestId = ++locationRequestRef.current;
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
			if (requestId === locationRequestRef.current) setResolvingLocation(false);
		}
	}, [mapConfig, patch]);

	/** Store a place picked from the map modal. */
	const applyLocation = useCallback((value: string, name?: string) => {
		const coords = parseCoordinateLocation(value);
		if (!coords) {
			locationRequestRef.current++;
			setResolvingLocation(false);
			patch({ location: value, locationName: name || value });
			return;
		}

		const key = coordinateKey(coords.lat, coords.lon);
		const stored = `${coords.lat.toFixed(4)}, ${coords.lon.toFixed(4)}`;
		const provided = (name ?? '').trim();
		if (provided) setCachedPlaceName(key, provided);
		const cached = provided || getCachedPlaceName(key) || '';
		const requestId = ++locationRequestRef.current;
		if (cached) {
			setResolvingLocation(false);
			patch({ location: stored, locationName: cached });
			return;
		}

		// Coordinates without a name: never show the raw pair as the place name.
		// Keep the field empty (with its resolving placeholder) until we have one.
		patch({ location: stored, locationName: '' });
		setResolvingLocation(true);
		void resolvePlaceName(mapConfig, coords.lat, coords.lon).then((resolved) => {
			const stillCurrent = requestId === locationRequestRef.current
				&& draftRef.current.location === stored
				&& draftRef.current.locationName === '';
			if (resolved && stillCurrent) patch({ locationName: resolved });
			if (!resolved && stillCurrent) new Notice(strings.entryEditor.resolveLocationFailed);
		}).finally(() => {
			if (requestId === locationRequestRef.current) setResolvingLocation(false);
		});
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
