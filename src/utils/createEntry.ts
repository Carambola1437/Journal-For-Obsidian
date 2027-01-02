import { App, TFolder, TFile } from 'obsidian';
import type { JournalViewPluginLike } from '../types';
import { openEntry } from './openEntry';

/**
 * Default frontmatter for a new Apple Journal entry.
 * The `date` field drives the journal date; weather and location are the
 * small Apple Journal–style details shown on each entry card.
 */
const DEFAULT_TEMPLATE = [
	'---',
	'date: {{date}}',
	'weather:',
	'location:',
	'title: {{title}}',
	'---',
	'',
	'',
	'',
].join('\n');

/** Fill the supported template tokens with the current date / time. */
function fillTemplate(raw: string, tokens: Record<string, string>): string {
	let result = raw;
	for (const [key, value] of Object.entries(tokens)) {
		result = result.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), value);
	}
	return result;
}

/**
 * Create a new journal entry (dated filename + frontmatter) and open it.
 * Shared by the header button and the empty state button.
 */
export async function createNewEntry(
	app: App,
	plugin: JournalViewPluginLike | null,
	targetFolderPath: string | null
): Promise<TFile | null> {
	try {
		// Resolve the folder that should hold the new entry (the current group's
		// folder). Create it when it does not exist yet.
		let targetFolder: TFolder | null = null;
		if (targetFolderPath) {
			let folder = app.vault.getAbstractFileByPath(targetFolderPath);
			if (!(folder instanceof TFolder)) {
				try {
					await app.vault.createFolder(targetFolderPath);
				} catch {
					// The folder may have been created concurrently.
				}
				folder = app.vault.getAbstractFileByPath(targetFolderPath);
			}
			if (folder instanceof TFolder) targetFolder = folder;
		}
		if (!targetFolder) {
			const rootFolders = app.vault.getAllFolders();
			targetFolder = rootFolders.length > 0 ? (rootFolders[0].parent ?? null) : null;
		}
		if (!targetFolder) targetFolder = app.vault.getRoot();

		const now = new Date();
		const year = now.getFullYear();
		const month = String(now.getMonth() + 1).padStart(2, '0');
		const day = String(now.getDate()).padStart(2, '0');
		const dateStr = `${year}-${month}-${day}`;
		const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
		const tokens: Record<string, string> = {
			date: dateStr,
			year: String(year),
			month,
			day,
			title: `${year}年${month}月${day}日`,
			time: timeStr,
		};

		// Read the configured template, or fall back to the built-in one.
		let content: string;
		const templatePath = plugin?.settings?.templatePath;
		if (templatePath) {
			const templateFile = app.vault.getAbstractFileByPath(templatePath);
			if (templateFile instanceof TFile) {
				const raw = await app.vault.read(templateFile);
				content = fillTemplate(raw, tokens);
			} else {
				content = fillTemplate(DEFAULT_TEMPLATE, tokens);
			}
		} else {
			content = fillTemplate(DEFAULT_TEMPLATE, tokens);
		}

		// Date-based filename, with a numeric suffix on conflict.
		const baseName = dateStr;
		let finalPath = targetFolder.path === '/'
			? `${baseName}.md`
			: `${targetFolder.path}/${baseName}.md`;
		let counter = 1;
		while (await app.vault.adapter.exists(finalPath)) {
			finalPath = targetFolder.path === '/'
				? `${baseName} ${counter}.md`
				: `${targetFolder.path}/${baseName} ${counter}.md`;
			counter++;
			if (counter > 100) break;
		}

		const newFile = await app.vault.create(finalPath, content);

		await openEntry(app, newFile, plugin?.settings);

		return newFile;
	} catch {
		return null;
	}
}
