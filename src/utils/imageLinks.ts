import { App, TFile } from 'obsidian';
import { imageLinkTarget, makeImageLink } from './noteFormat';
import { ImagePickerModal } from './ImagePickerModal';

/** Resolve an image embed link to a displayable resource URL. */
export function resolveImageUrl(app: App, link: string, sourcePath: string): string {
	const target = imageLinkTarget(link);
	if (!target) return '';
	if (/^https?:\/\//i.test(target)) return target;
	try {
		const imageFile = app.metadataCache.getFirstLinkpathDest(target, sourcePath);
		if (imageFile instanceof TFile) return app.vault.getResourcePath(imageFile);
		const byPath = app.vault.getAbstractFileByPath(target);
		if (byPath instanceof TFile) return app.vault.getResourcePath(byPath);
	} catch {
		// Ignore unresolved images.
	}
	return '';
}

/** Open the vault image picker and hand back wiki links for the chosen files. */
export function pickImages(app: App, onPick: (links: string[]) => void): void {
	new ImagePickerModal(app, (paths) => {
		if (paths.length) onPick(paths.map(makeImageLink));
	}).open();
}
