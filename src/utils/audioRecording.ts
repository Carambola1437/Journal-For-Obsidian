import type { App } from 'obsidian';
import { makeAudioLink } from './noteFormat';
import {
	availableImagePath,
	ensureVaultFolder,
	isValidVaultFolderPath,
	normalizeVaultFolderPath,
} from './imageStorage';

/**
 * Browser recording helpers for journal voice memos.
 *
 * Everything here is defensive about the environment: Obsidian runs on
 * Electron and mobile WebViews whose MediaRecorder support (and the mime
 * types it accepts) differs, so capability checks happen before recording
 * and the recorder constructor is read from `window` as `any`.
 */

/** Mime types we are willing to record, in order of preference. */
const MIME_CANDIDATES = [
	'audio/webm;codecs=opus',
	'audio/webm',
	'audio/ogg;codecs=opus',
	'audio/mp4',
	'audio/mpeg',
];

/** Whether this environment can capture audio at all. */
export function isRecordingSupported(): boolean {
	if (typeof navigator === 'undefined' || typeof window === 'undefined') return false;
	const mediaDevices = (navigator as any).mediaDevices;
	const Recorder = (window as any).MediaRecorder;
	return !!mediaDevices
		&& typeof mediaDevices.getUserMedia === 'function'
		&& typeof Recorder === 'function';
}

/** First supported recording mime type, or '' when the browser has no preference. */
export function pickRecordingMimeType(): string {
	if (typeof window === 'undefined') return '';
	const Recorder = (window as any).MediaRecorder;
	if (!Recorder || typeof Recorder.isTypeSupported !== 'function') return '';
	for (const type of MIME_CANDIDATES) {
		try {
			if (Recorder.isTypeSupported(type)) return type;
		} catch {
			// Keep probing the remaining candidates.
		}
	}
	return '';
}

/** File extension for a recorded blob's mime type. */
export function extensionForMimeType(type: string): string {
	const normalized = (type || '').toLowerCase().split(';')[0].trim();
	switch (normalized) {
		case 'audio/webm':
			return 'webm';
		case 'audio/ogg':
			return 'ogg';
		case 'audio/mp4':
		case 'audio/x-m4a':
		case 'audio/m4a':
			return 'm4a';
		case 'audio/mpeg':
		case 'audio/mp3':
			return 'mp3';
		case 'audio/wav':
		case 'audio/x-wav':
		case 'audio/wave':
			return 'wav';
		case 'audio/aac':
			return 'aac';
		case 'audio/opus':
			return 'opus';
		case 'audio/flac':
		case 'audio/x-flac':
			return 'flac';
		case 'audio/aiff':
		case 'audio/x-aiff':
			return 'aiff';
		case 'audio/amr':
			return 'amr';
		case 'audio/wma':
		case 'audio/x-ms-wma':
			return 'wma';
		case 'audio/mka':
		case 'audio/x-matroska':
			return 'mka';
		case 'audio/caf':
		case 'audio/x-caf':
			return 'caf';
		default:
			// Unknown or empty type: webm is the MediaRecorder default in Chromium.
			return 'webm';
	}
}

function pad2(value: number): string {
	return value < 10 ? `0${value}` : `${value}`;
}

/** `recording-YYYYMMDD-HHmmss.<ext>` in local time. */
export function recordingFileName(date: Date, extension: string): string {
	const stamp = `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}`
		+ `-${pad2(date.getHours())}${pad2(date.getMinutes())}${pad2(date.getSeconds())}`;
	return `recording-${stamp}.${extension}`;
}

export interface SavedAudioRecording {
	/** Vault-relative path of the created file. */
	path: string;
	/** Wiki embed link (`![[path]]`) to append to the journal note. */
	link: string;
}

/**
 * Write a recorded blob into the vault (under the configured attachment
 * folder) and return its embed link. Throws when the folder or file cannot be
 * created; callers surface a "could not save" notice.
 */
export async function saveAudioRecording(
	app: App,
	blob: Blob,
	folder: string,
	now: Date = new Date(Date.now())
): Promise<SavedAudioRecording> {
	const normalized = normalizeVaultFolderPath(folder || '');
	const targetFolder = isValidVaultFolderPath(normalized) ? normalized : '';
	if (targetFolder) {
		const ready = await ensureVaultFolder(app, targetFolder);
		if (!ready) throw new Error(`Could not create the recording folder: ${targetFolder}`);
	}

	const extension = extensionForMimeType(blob.type || '');
	const filename = recordingFileName(now, extension);
	const path = availableImagePath(app, targetFolder, filename);
	const data = await blob.arrayBuffer();
	const created = await app.vault.createBinary(path, data);
	const savedPath = (created && created.path) || path;
	return { path: savedPath, link: makeAudioLink(savedPath) };
}
