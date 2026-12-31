import { App, TFolder, TFile } from 'obsidian';

/** All folders in the vault, sorted by path. */
export function getAllFolders(app: App): TFolder[] {
	return [...app.vault.getAllFolders()].sort((a, b) => a.path.localeCompare(b.path));
}

/** All Markdown files inside a folder, recursively. */
export function getMarkdownFilesRecursive(folder: TFolder): TFile[] {
	const files: TFile[] = [];
	for (const child of folder.children) {
		if (child instanceof TFile && child.extension === 'md') files.push(child);
		else if (child instanceof TFolder) files.push(...getMarkdownFilesRecursive(child));
	}
	return files;
}

/** Direct Markdown children of a folder (no subfolders), sorted. */
export function getMarkdownFilesInFolder(app: App, folderPath: string | null): TFile[] {
	if (!folderPath) return [];
	const folder = app.vault.getAbstractFileByPath(folderPath);
	if (!(folder instanceof TFolder)) return [];
	return (folder.children ?? [])
		.filter((child): child is TFile => child instanceof TFile && child.extension === 'md')
		.sort((a, b) => a.path.localeCompare(b.path));
}

/** Frontmatter keys actually used by notes in a folder. */
export function getFrontmatterFields(app: App, folderPath: string | null): Set<string> {
	const fields = new Set<string>();
	if (!folderPath) return fields;
	const folder = app.vault.getAbstractFileByPath(folderPath);
	if (!(folder instanceof TFolder)) return fields;
	for (const file of getMarkdownFilesRecursive(folder)) {
		const frontmatter = app.metadataCache.getFileCache(file)?.frontmatter;
		if (!frontmatter) continue;
		for (const key of Object.keys(frontmatter)) fields.add(key);
	}
	return fields;
}
