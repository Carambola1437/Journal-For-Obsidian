import { App, TFolder } from 'obsidian';

/**
 * Helpers for the plugin's "default image save location" setting.
 *
 * The setting stores a vault-relative folder path; an empty string means the
 * vault root. Only safe, user-visible folders are allowed (no absolute paths,
 * no `..`, no hidden/system folders).
 */

/** Normalize user input into a vault-relative folder path. */
export function normalizeVaultFolderPath(raw: string): string {
	const replaced = raw.trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
	return replaced
		.split('/')
		.map((segment) => segment.trim())
		.filter((segment) => segment.length > 0)
		.join('/');
}

/** Whether a normalized path is safe to use as an image folder. Empty = root. */
export function isValidVaultFolderPath(path: string): boolean {
	if (!path) return true;
	return path.split('/').every((segment) =>
		segment !== ''
		&& segment !== '.'
		&& segment !== '..'
		&& !segment.startsWith('.')
		&& !/[<>:"|?*\u0000-\u001f]/.test(segment)
	);
}

/** Ensure a nested vault folder exists. Returns false if a file blocks the path. */
export async function ensureVaultFolder(app: App, folderPath: string): Promise<boolean> {
	const path = normalizeVaultFolderPath(folderPath);
	if (!path) return true;
	if (!isValidVaultFolderPath(path)) return false;

	let current = '';
	for (const segment of path.split('/')) {
		current = current ? `${current}/${segment}` : segment;
		const existing = app.vault.getAbstractFileByPath(current);
		if (existing) {
			if (!(existing instanceof TFolder)) return false;
			continue;
		}
		try {
			await app.vault.createFolder(current);
		} catch {
			// The folder may have been created concurrently; verify below.
		}
		if (!(app.vault.getAbstractFileByPath(current) instanceof TFolder)) return false;
	}
	return true;
}

/** Pick a non-colliding path inside `folder` (or the vault root when empty). */
export function availableImagePath(app: App, folder: string, filename: string): string {
	const normalized = normalizeVaultFolderPath(folder);
	const safeFolder = isValidVaultFolderPath(normalized) ? normalized : '';
	const dot = filename.lastIndexOf('.');
	const base = dot > 0 ? filename.slice(0, dot) : filename;
	const ext = dot > 0 ? filename.slice(dot) : '';
	const join = (name: string) => (safeFolder ? `${safeFolder}/${name}` : name);

	let candidate = join(filename);
	let counter = 1;
	while (app.vault.getAbstractFileByPath(candidate)) {
		candidate = join(`${base} ${counter}${ext}`);
		counter++;
	}
	return candidate;
}
