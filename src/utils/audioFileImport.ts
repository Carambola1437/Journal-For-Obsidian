import type { App, TFile } from 'obsidian';
import { AUDIO_EXTENSIONS, makeAudioLink } from './noteFormat';
import { extensionForMimeType } from './audioRecording';
import {
	availableImagePath,
	ensureVaultFolder,
	isValidVaultFolderPath,
	normalizeVaultFolderPath,
} from './imageStorage';

/**
 * Import audio files chosen from the device (file picker / share sheet) into
 * the vault, then return wiki embed links for the journal note.
 *
 * The destination is the plugin's "Default image save location" setting:
 * either the vault root or a folder inside the vault (created on demand).
 * File names keep the user's original name (cleaned of characters that are
 * illegal on Windows / Android / iOS); collisions get a ` 1`, ` 2`, … suffix.
 */

export interface AudioImportResult {
	links: string[];
	imported: TFile[];
	failed: number;
}

/** Lower-cased audio extension of the file name, or '' when it is not audio. */
function fileExtension(file: File): string {
	// Trailing dots / spaces are illegal on Windows; ignore them when matching.
	const clean = file.name.trim().replace(/[. ]+$/g, '');
	const fromName = clean.match(/\.([a-zA-Z0-9]+)$/)?.[1]?.toLowerCase();
	return fromName && AUDIO_EXTENSIONS.has(fromName) ? fromName : '';
}

/** Whether the picked file should be treated as an audio attachment. */
export function isAudioFile(file: File): boolean {
	if ((file.type || '').startsWith('audio/')) return true;
	return fileExtension(file) !== '';
}

/**
 * Extension for the saved copy: keep a recognised audio extension from the
 * original name; otherwise infer one from the MIME type (falling back to the
 * recorder's webm default for unknown types).
 */
function targetExtension(file: File): string {
	const fromName = fileExtension(file);
	if (fromName) return fromName;
	const fromType = extensionForMimeType(file.type || '');
	return AUDIO_EXTENSIONS.has(fromType) ? fromType : 'webm';
}

function sanitizeBaseName(name: string): string {
	// Drop trailing dots / spaces (illegal on Windows) before splitting off the extension.
	const withoutExt = name.trim().replace(/[. ]+$/g, '').replace(/\.[^.]+$/, '');
	const cleaned = withoutExt
		// Characters not allowed in Windows / Android / iOS file names
		.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, 80)
		.replace(/[. ]+$/g, '');
	return cleaned || `audio-${Date.now()}`;
}

/**
 * Copy a list of files picked on the device into the vault.
 * Non-audio files are counted as failed; a single failure never aborts the
 * rest of the batch.
 * @param targetFolder vault-relative folder from settings; empty = vault root
 * @param onProgress optional callback with the number of processed files
 */
export async function importAudioFiles(
	app: App,
	files: File[],
	targetFolder: string,
	onProgress?: (done: number, total: number) => void
): Promise<AudioImportResult> {
	const links: string[] = [];
	const imported: TFile[] = [];
	const candidates = files.filter(isAudioFile);
	let failed = files.length - candidates.length;

	const normalized = normalizeVaultFolderPath(targetFolder || '');
	const folder = isValidVaultFolderPath(normalized) ? normalized : '';
	if (folder) {
		const ready = await ensureVaultFolder(app, folder);
		if (!ready) {
			return { links, imported, failed: files.length };
		}
	}

	for (let index = 0; index < candidates.length; index++) {
		const file = candidates[index];
		try {
			const data = await file.arrayBuffer();
			const filename = `${sanitizeBaseName(file.name)}.${targetExtension(file)}`;
			const path = availableImagePath(app, folder, filename);
			const created = await app.vault.createBinary(path, data);
			const savedPath = (created && created.path) || path;
			if (created) imported.push(created);
			links.push(makeAudioLink(savedPath));
		} catch {
			failed++;
		}
		onProgress?.(index + 1, candidates.length);
	}

	return { links, imported, failed };
}
