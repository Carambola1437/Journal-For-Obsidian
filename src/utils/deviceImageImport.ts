import type { App, TFile } from 'obsidian';
import { makeImageLink } from './noteFormat';
import { parsePhotoMetadata } from './exif';
import { savePhotoMetadata } from './photoMetadataStore';
import { availableImagePath, ensureVaultFolder, isValidVaultFolderPath, normalizeVaultFolderPath } from './imageStorage';

/**
 * Import photos chosen from the device (phone album / camera roll / file
 * picker) into the vault, then return wiki embed links for the journal note.
 *
 * The destination is the plugin's "Default image save location" setting:
 * either the vault root or a folder inside the vault (created on demand).
 */

const IMAGE_EXTENSIONS = new Set([
	'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico', 'avif', 'heic', 'heif',
]);

export interface DeviceImportResult {
	links: string[];
	imported: TFile[];
	failed: number;
}

function fileExtension(file: File): string {
	const fromName = file.name.match(/\.([a-zA-Z0-9]+)$/)?.[1]?.toLowerCase();
	if (fromName && IMAGE_EXTENSIONS.has(fromName)) return fromName;
	return '';
}

function isImageFile(file: File): boolean {
	if (file.type.startsWith('image/')) return true;
	return fileExtension(file) !== '';
}

function targetExtension(file: File): string {
	const fromName = fileExtension(file);
	if (fromName) return fromName;
	const fromType = (file.type.split('/')[1] ?? '').toLowerCase().split('+')[0];
	if (fromType === 'jpeg') return 'jpg';
	return IMAGE_EXTENSIONS.has(fromType) ? fromType : 'png';
}

function sanitizeBaseName(name: string): string {
	const withoutExt = name.replace(/\.[^.]+$/, '');
	const cleaned = withoutExt
		// Characters not allowed in Windows / Android / iOS file names
		.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, 80);
	return cleaned || `photo-${Date.now()}`;
}

/**
 * iPhones often hand HEIC/HEIF files to web file inputs. Convert those to JPEG
 * when the current WebView can decode them, so the photo also renders on
 * desktop Obsidian. Other formats keep their original bytes untouched.
 */
async function readImageBytes(
	file: File,
	original: ArrayBuffer,
	ext: string
): Promise<{ data: ArrayBuffer; ext: string }> {
	const isHeic = ext === 'heic' || ext === 'heif' || file.type === 'image/heic' || file.type === 'image/heif';
	if (isHeic && typeof createImageBitmap === 'function') {
		try {
			const bitmap = await createImageBitmap(file);
			const maxDim = 4096;
			const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
			const canvas = document.createElement('canvas');
			canvas.width = Math.max(1, Math.round(bitmap.width * scale));
			canvas.height = Math.max(1, Math.round(bitmap.height * scale));
			const ctx = canvas.getContext('2d');
			if (ctx) {
				ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
				bitmap.close();
				const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
				if (blob) return { data: await blob.arrayBuffer(), ext: 'jpg' };
			} else {
				bitmap.close();
			}
		} catch {
			// Cannot decode HEIC here — keep the original file and let the OS handle it.
		}
	}
	return { data: original, ext };
}

/**
 * Import a list of files selected on the device.
 * @param targetFolder vault-relative folder from settings; empty = vault root
 * @param onProgress optional callback with number of processed photos
 */
export async function importDeviceImages(
	app: App,
	files: File[],
	targetFolder: string,
	onProgress?: (done: number, total: number) => void
): Promise<DeviceImportResult> {
	const links: string[] = [];
	const imported: TFile[] = [];
	const candidates = files.filter(isImageFile);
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
			const original = await file.arrayBuffer();
			// Read EXIF from the original bytes before any HEIC → JPEG conversion.
			const metadata = parsePhotoMetadata(original);
			const { data, ext } = await readImageBytes(file, original, targetExtension(file));
			const filename = `${sanitizeBaseName(file.name)}.${ext}`;
			const path = availableImagePath(app, folder, filename);
			const created = await app.vault.createBinary(path, data);
			savePhotoMetadata(created.path, created.stat.mtime, metadata);
			imported.push(created);
			links.push(makeImageLink(created.path));
		} catch {
			failed++;
		}
		onProgress?.(index + 1, candidates.length);
	}

	return { links, imported, failed };
}
