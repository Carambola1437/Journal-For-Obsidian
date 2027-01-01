import { App, TFile } from 'obsidian';
import { imageLinkTarget } from './noteFormat';
import { parsePhotoMetadata, type PhotoMetadata } from './exif';
import { getCachedPhotoMetadata, savePhotoMetadata } from './photoMetadataStore';

export interface PhotoMetadataCandidate {
	link: string;
	name: string;
	/** Displayable resource URL for thumbnails (app://… on desktop/mobile). */
	url: string;
	date?: string;
	time?: string;
	/** Place name from the photo's EXIF ImageDescription (UTF-8). */
	place?: string;
	lat?: number;
	lon?: number;
}

/**
 * Apple Journal's map cards (`multiPinMap` images) are rendered map thumbnails,
 * not photos: they carry GPS coordinates (and a place name) but no capture
 * date. They must never be offered as photo locations.
 */
export function isMapCardMetadata(metadata: PhotoMetadata): boolean {
	return metadata.lat !== undefined
		&& metadata.lon !== undefined
		&& !metadata.date;
}

/** Location metadata read from one of the entry's photos (location picker shortcuts). */
export interface PhotoLocationOption {
	name: string;
	/** Place name from the photo's EXIF ImageDescription (UTF-8). */
	place?: string;
	/** GPS coordinates from the photo's EXIF, when the photo has them. */
	lat?: number;
	lon?: number;
	/** Thumbnail URL of the photo itself (never a map image). */
	url?: string;
}

/**
 * Location shortcuts for the location picker: every photo in the entry that
 * carries a place name or GPS coordinates in its own metadata. Map cards were
 * already dropped by `loadPhotoMetadataCandidates`.
 */
export function photoLocationOptions(candidates: PhotoMetadataCandidate[]): PhotoLocationOption[] {
	return candidates
		.filter((item) => !!item.place || (item.lat !== undefined && item.lon !== undefined))
		.map((item) => ({
			name: item.name,
			place: item.place,
			lat: item.lat,
			lon: item.lon,
			url: item.url,
		}));
}

/** Resolve an image embed link in the note to its vault file. */
export function resolveImageFile(app: App, link: string, sourcePath: string): TFile | null {
	const target = imageLinkTarget(link);
	if (!target || /^https?:\/\//i.test(target)) return null;
	try {
		const dest = app.metadataCache.getFirstLinkpathDest(target, sourcePath);
		if (dest instanceof TFile) return dest;
	} catch {
		// Fall back to an exact path lookup below.
	}
	const direct = app.vault.getAbstractFileByPath(target);
	return direct instanceof TFile ? direct : null;
}

/**
 * Read (or reuse cached) EXIF metadata for a vault image.
 * Returns null only when the binary could not be read.
 */
export async function getPhotoMetadata(app: App, file: TFile): Promise<PhotoMetadata | null> {
	const cached = getCachedPhotoMetadata(file.path, file.stat.mtime);
	if (cached) return cached;
	try {
		const buffer = await app.vault.readBinary(file);
		const metadata = parsePhotoMetadata(buffer);
		savePhotoMetadata(file.path, file.stat.mtime, metadata);
		return metadata;
	} catch {
		return null;
	}
}

/**
 * Load metadata for the photos embedded in a journal entry.
 * Photos without any usable EXIF are omitted from the result.
 */
export async function loadPhotoMetadataCandidates(
	app: App,
	images: string[],
	sourcePath: string
): Promise<PhotoMetadataCandidate[]> {
	const candidates: PhotoMetadataCandidate[] = [];
	for (const link of images) {
		const file = resolveImageFile(app, link, sourcePath);
		if (!file) continue;
		const metadata = await getPhotoMetadata(app, file);
		if (!metadata) continue;
		if (isMapCardMetadata(metadata)) continue;
		if (metadata.date || metadata.place || (metadata.lat !== undefined && metadata.lon !== undefined)) {
			let url = '';
			try {
				url = app.vault.getResourcePath(file);
			} catch {
				// Thumbnail unavailable — UI falls back to an icon.
			}
			candidates.push({
				link,
				name: file.basename || file.name,
				url,
				date: metadata.date,
				time: metadata.time,
				place: metadata.place,
				lat: metadata.lat,
				lon: metadata.lon,
			});
		}
	}
	return candidates;
}
