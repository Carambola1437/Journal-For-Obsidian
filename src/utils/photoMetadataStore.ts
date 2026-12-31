/**
 * Local cache for photo EXIF metadata (capture date/time + GPS).
 * Keyed by `path@mtime`, so replacing a photo invalidates its entry.
 * Stored in localStorage; also populated during import (important for HEIC
 * photos that are converted to JPEG and would otherwise lose EXIF).
 */
import type { PhotoMetadata } from './exif';

const STORAGE_KEY = 'apple-journal-photo-metadata-v1';
const MAX_ENTRIES = 500;

let memory: Map<string, PhotoMetadata> | null = null;

function hasLocalStorage(): boolean {
	try {
		return typeof localStorage !== 'undefined';
	} catch {
		return false;
	}
}

function load(): Map<string, PhotoMetadata> {
	if (memory) return memory;
	memory = new Map();
	if (!hasLocalStorage()) return memory;
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (!raw) return memory;
		const parsed = JSON.parse(raw) as Record<string, PhotoMetadata>;
		if (parsed && typeof parsed === 'object') {
			for (const [key, value] of Object.entries(parsed)) {
				if (value && typeof value === 'object') memory.set(key, value);
			}
		}
	} catch {
		// Corrupt cache — start fresh.
	}
	return memory;
}

function persist(map: Map<string, PhotoMetadata>): void {
	if (!hasLocalStorage()) return;
	try {
		const entries = Array.from(map.entries());
		const trimmed = entries.length > MAX_ENTRIES ? entries.slice(entries.length - MAX_ENTRIES) : entries;
		localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(trimmed)));
	} catch {
		// Storage quota or privacy mode — memory cache still works this session.
	}
}

export function photoMetadataKey(path: string, mtime: number): string {
	return `${path}@${mtime}`;
}

/** Returns undefined when not cached; an empty object means "parsed, no EXIF". */
export function getCachedPhotoMetadata(path: string, mtime: number): PhotoMetadata | undefined {
	return load().get(photoMetadataKey(path, mtime));
}

export function savePhotoMetadata(path: string, mtime: number, metadata: PhotoMetadata): void {
	const map = load();
	const key = photoMetadataKey(path, mtime);
	map.delete(key);
	map.set(key, metadata);
	persist(map);
}

export function clearPhotoMetadataCache(): void {
	memory = new Map();
	if (!hasLocalStorage()) return;
	try {
		localStorage.removeItem(STORAGE_KEY);
	} catch {
		// ignore
	}
}
