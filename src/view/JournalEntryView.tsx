import { ItemView, WorkspaceLeaf, App, TFile } from 'obsidian';
import React from 'react';
import { createRoot, Root } from 'react-dom/client';
import { strings } from '../i18n';
import { JournalEntryEditor } from '../components/JournalEntryEditor';
import type { JournalViewPluginLike } from '../types';

export const JOURNAL_ENTRY_VIEW_TYPE = 'journal-entry-view';

export interface JournalEntryViewState extends Record<string, unknown> {
	filePath?: string;
}

/** A focused entry editor: photos at the top, prose below, never interleaved. */
export class JournalEntryView extends ItemView {
	private root: Root | null = null;
	private filePath: string | null = null;
	private appRef: App;
	private plugin: JournalViewPluginLike | null;

	constructor(leaf: WorkspaceLeaf, app: App, plugin?: JournalViewPluginLike) {
		super(leaf);
		this.appRef = app;
		this.plugin = plugin ?? null;
	}

	getViewType(): string {
		return JOURNAL_ENTRY_VIEW_TYPE;
	}

	getDisplayText(): string {
		if (!this.filePath) return strings.entryEditor.viewName;
		const name = this.filePath.split('/').pop() ?? this.filePath;
		return name.replace(/\.md$/i, '');
	}

	getIcon(): string {
		return 'book-open';
	}

	getState(): JournalEntryViewState {
		return { filePath: this.filePath ?? undefined };
	}

	async setState(state: unknown): Promise<void> {
		const s = state as JournalEntryViewState | null;
		if (s && typeof s.filePath === 'string') {
			this.filePath = s.filePath;
		}
		this.renderReact();
	}

	/** Point this view at a (possibly different) file. */
	setFilePath(path: string): void {
		this.filePath = path;
		this.renderReact();
	}

	async onOpen(): Promise<void> {
		this.root = createRoot(this.contentEl);
		this.renderReact();
	}

	onClose(): Promise<void> {
		this.root?.unmount();
		this.root = null;
		return Promise.resolve();
	}

	private getFile(): TFile | null {
		if (!this.filePath) return null;
		const file = this.appRef.vault.getAbstractFileByPath(this.filePath);
		return file instanceof TFile ? file : null;
	}

	private renderReact(): void {
		if (!this.root) return;
		const file = this.getFile();
		if (!file) {
			this.root.render(<div className="aj-entry-missing">{strings.common.error}</div>);
			return;
		}
		this.root.render(
			<React.StrictMode>
				<JournalEntryEditor
					app={this.appRef}
					file={file}
					plugin={this.plugin}
					onOpenMarkdown={() => void this.openInMarkdown()}
				/>
			</React.StrictMode>
		);
	}

	private async openInMarkdown(): Promise<void> {
		const file = this.getFile();
		if (!file) return;
		await this.leaf.openFile(file, { active: true });
	}
}
