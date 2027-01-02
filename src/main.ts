import { App, Plugin, Notice } from 'obsidian';
import { JournalView, JOURNAL_VIEW_TYPE } from './view/JournalView';
import { JournalEntryView, JOURNAL_ENTRY_VIEW_TYPE } from './view/JournalEntryView';
import { strings } from './i18n';
import { JournalPluginSettings, DEFAULT_SETTINGS } from './settings';
import { JournalSettingTab } from './settings/JournalSettingTab';
import { EditorImageLayout } from './editor/EditorImageLayout';
import { initializeStorage, shutdownStorage } from './storage/storageLifecycle';
import { openJournalEntry } from './utils/openEntry';
import { decryptSecret, encryptSecret, generateSalt } from './utils/secretStorage';
import { applyUiStyle, LUCIAN_STYLE_CLASS, resolveUiStyle } from './utils/uiStyle';
import {
	ensureDefaultGroup,
	ensureGroupFolder,
	getActiveGroup,
	groupFolderPath,
} from './utils/journalGroups';

export class AppleJournalPlugin extends Plugin {
	settings: JournalPluginSettings;
	view: JournalView | null = null;
	private editorImageLayout: EditorImageLayout | null = null;
	private cryptoSalt = '';

	async onload() {
		await this.loadSettings();
		// First use: make sure a journal group exists (the default 「手记」).
		if (ensureDefaultGroup(this.settings)) {
			await this.saveSettings();
		}
		void ensureGroupFolder(this.app, this.settings, getActiveGroup(this.settings)).catch(() => {});
		// Apply the chosen interface style (Lucian or classic) before any view opens.
		applyUiStyle(resolveUiStyle(this.settings));

		// Apply image gap globally (editor image layout needs it)
		document.documentElement.style.setProperty('--journal-image-gap', `${this.settings.imageGap}px`);

		// Complete IndexedDB init before registering view to avoid storage not ready when view opens
		await initializeStorage(this.app).catch(() => {});

		// Journal-style image layout in Live Preview (notes in default folder)
		this.editorImageLayout = new EditorImageLayout(this.app, this);
		this.editorImageLayout.initialize();

		// Register view
		this.registerView(JOURNAL_VIEW_TYPE, (leaf) => {
			const view = new JournalView(leaf, this.app, this);
			this.view = view;
			return view;
		});

		// Dedicated entry editor: photos above, prose below
		this.registerView(JOURNAL_ENTRY_VIEW_TYPE, (leaf) => {
			return new JournalEntryView(leaf, this.app, this);
		});

		// Sidebar ribbon button: one-click access to the journal view
		this.addRibbonIcon('book-open', strings.commands.openJournal, () => {
			void (async () => {
				try {
					await this.activateView();
				} catch {
					/* Silent on activation failure */
				}
			})();
		});

		// Add command to open view
		this.addCommand({
			id: 'open-journal-view',
			name: strings.commands.openJournal,
			callback: () => {
				void (async () => {
					try {
						await this.activateView();
					} catch {
						/* Silent on activation failure */
					}
				})();
			},
		});

		// Add command to refresh journal view
		this.addCommand({
			id: 'refresh-journal-view',
			name: strings.commands.refreshJournal,
			callback: () => {
				if (this.view) {
					void this.view.refresh();
				}
			},
		});

		// Edit the active Markdown note in the journal editor
		this.addCommand({
			id: 'edit-in-journal-editor',
			name: strings.entryEditor.viewName,
			checkCallback: (checking) => {
				const file = this.app.workspace.getActiveFile();
				if (!file || file.extension !== 'md') return false;
				if (!checking) void openJournalEntry(this.app, file, true);
				return true;
			},
		});

		// Add settings tab
		this.addSettingTab(new JournalSettingTab(this.app, this));

		// If view already open, activate it
		this.app.workspace.onLayoutReady(() => {
			const existingLeaf = this.app.workspace.getLeavesOfType(JOURNAL_VIEW_TYPE)[0];
			if (existingLeaf && existingLeaf.view instanceof JournalView) {
				this.view = existingLeaf.view;
			}
		});

	}

	onunload() {
		this.editorImageLayout?.destroy();
		shutdownStorage();
		document.body.classList.remove(LUCIAN_STYLE_CLASS);
	}

	async activateView() {
		// First use: make sure a journal group exists (the default 「手记」).
		if (ensureDefaultGroup(this.settings)) {
			await this.saveSettings();
		}
		// Require a choice: folder, scan entire vault, or legacy folderPath
		const folderSetting = this.settings.defaultFolderPath || this.settings.folderPath;
		if (!folderSetting) {
			new Notice(strings.commands.selectFolderFirst);
			interface AppWithSetting extends App {
				setting?: { open?: () => void; openTabById?: (id: string) => void };
			}
			const appWithSetting = this.app as AppWithSetting;
			if (appWithSetting.setting?.open) {
				appWithSetting.setting.open();
				if (appWithSetting.setting.openTabById && this.manifest?.id) {
					appWithSetting.setting.openTabById(this.manifest.id);
				}
			}
			return;
		}

		const { workspace } = this.app;
		let leaf = workspace.getLeavesOfType(JOURNAL_VIEW_TYPE)[0];

		if (!leaf) {
			const newLeaf = workspace.getLeaf(true);
			if (newLeaf) {
				await newLeaf.setViewState({ type: JOURNAL_VIEW_TYPE, active: true });
				leaf = newLeaf;
			}
		}

		if (leaf && leaf.view instanceof JournalView) {
			// Open the current group: <default folder>/<group> (or <group> at the vault root).
			const group = getActiveGroup(this.settings);
			await ensureGroupFolder(this.app, this.settings, group);
			const targetPath: string = groupFolderPath(this.settings, group);

			// Force set targetFolderPath (even if same, ensures correct state)
			// Ensures correct restore when view is replaced and reopened
			const previousPath = leaf.view.targetFolderPath;
			leaf.view.targetFolderPath = targetPath;

			// Refresh if path changed or view just opened (needs init)
			// Check leaf's viewState to determine if view was just created
			const viewState = leaf.getViewState();
			const isNewView = !viewState.state || !viewState.state.targetFolderPath;

			if (previousPath !== targetPath || isNewView) {
				await leaf.view.refresh();
			}

			// Use setActiveLeaf to ensure tab is active and view visible (revealLeaf may be insufficient)
			void workspace.setActiveLeaf(leaf, { focus: true });
			void workspace.revealLeaf(leaf);
		}
	}

	async loadSettings() {
		const raw = (await this.loadData()) || {};
		const migrated = { ...raw } as Record<string, unknown>;
		// Migration: remove old defaultTemplate, use templatePath
		if ('defaultTemplate' in migrated) {
			delete migrated.defaultTemplate;
		}
		// Secrets live in their own encrypted section, never as plaintext fields.
		let salt = typeof raw.cryptoSalt === 'string' && raw.cryptoSalt ? raw.cryptoSalt : generateSalt();
		const secrets = (raw.secrets && typeof raw.secrets === 'object' ? raw.secrets : {}) as Record<string, string>;
		const needMigration = !raw.cryptoSalt || typeof raw.mapApiKey === 'string' || 'mapboxApiKey' in raw || 'amapApiKey' in raw;

		const legacyKey = typeof raw.mapApiKey === 'string'
			? await decryptSecret(raw.mapApiKey, salt)
			: '';
		const mapboxEnc = secrets.mapboxApiKey || (typeof raw.mapboxApiKey === 'string' && raw.mapProvider === 'mapbox' ? raw.mapApiKey : '');
		const amapEnc = secrets.amapApiKey || (typeof raw.mapApiKey === 'string' && raw.mapProvider === 'amap' ? raw.mapApiKey : '');

		migrated.mapboxApiKey = await decryptSecret(mapboxEnc, salt) || (raw.mapProvider === 'mapbox' ? legacyKey : '');
		migrated.amapApiKey = await decryptSecret(amapEnc, salt) || (raw.mapProvider === 'amap' ? legacyKey : '');
		delete migrated.mapApiKey;
		delete migrated.secrets;
		delete migrated.cryptoSalt;

		this.settings = Object.assign({}, DEFAULT_SETTINGS, migrated);
		this.cryptoSalt = salt;
		if (needMigration) await this.saveSettings();
	}

	async saveSettings() {
		const salt = this.cryptoSalt || generateSalt();
		this.cryptoSalt = salt;
		const plain = { ...this.settings } as Record<string, unknown>;
		delete plain.mapboxApiKey;
		delete plain.amapApiKey;
		const secrets = {
			mapboxApiKey: await encryptSecret(this.settings.mapboxApiKey || '', salt),
			amapApiKey: await encryptSecret(this.settings.amapApiKey || '', salt),
		};
		await this.saveData({ ...plain, cryptoSalt: salt, secrets });
	}
}

export default AppleJournalPlugin;
