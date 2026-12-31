import { App, TFile, WorkspaceLeaf } from 'obsidian';
import { JOURNAL_ENTRY_VIEW_TYPE, JournalEntryView } from '../view/JournalEntryView';
import type { JournalPluginSettings } from '../settings';

/**
 * Open a journal entry in the dedicated photo-top / text-below editor.
 * Reuses an already-open editor for the same file when possible.
 */
export async function openJournalEntry(app: App, file: TFile, newTab: boolean): Promise<void> {
	const { workspace } = app;

	const existing = workspace
		.getLeavesOfType(JOURNAL_ENTRY_VIEW_TYPE)
		.find((leaf) => {
			const view = leaf.view;
			return view instanceof JournalEntryView && view.getState().filePath === file.path;
		});

	let leaf: WorkspaceLeaf | null = existing ?? null;
	if (!leaf) {
		leaf = workspace.getLeaf(newTab);
	}
	if (!leaf) return;

	if (leaf.view instanceof JournalEntryView) {
		leaf.view.setFilePath(file.path);
	} else {
		await leaf.setViewState({
			type: JOURNAL_ENTRY_VIEW_TYPE,
			state: { filePath: file.path },
			active: true,
		});
	}

	void workspace.setActiveLeaf(leaf, { focus: true });
	void workspace.revealLeaf(leaf);
}

/**
 * Open an entry using the user's configured editor and tab behaviour.
 * Keep this as the single entry point for cards, calendar and memories.
 */
export async function openEntry(
	app: App,
	file: TFile,
	settings?: JournalPluginSettings | null
): Promise<void> {
	const newTab = settings?.openInNewTab !== false;
	if (settings?.useJournalEditor !== false) {
		await openJournalEntry(app, file, newTab);
		return;
	}

	if (newTab) {
		await app.workspace.openLinkText(file.path, '', true);
		return;
	}

	const activeLeaf = app.workspace.getMostRecentLeaf();
	const leaf = activeLeaf?.getViewState?.().type === 'apple-journal-view'
		? activeLeaf
		: app.workspace.getLeaf(false);
	await leaf?.openFile(file, { active: true });
}
