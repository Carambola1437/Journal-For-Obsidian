import { PluginSettingTab, Setting, App, Notice, TFolder, type TextComponent } from 'obsidian';
import { AppleJournalPlugin } from '../main';
import { strings } from '../i18n';
import { getStorage } from '../storage/storageLifecycle';
import { CREATION_ONLY_DATE_FIELD } from '../constants';
import { thumbnailBlobCache } from '../utils/thumbnailCache';
import {
	getAllFolders,
	getFrontmatterFields,
	getMarkdownFilesInFolder,
} from './vaultHelpers';
import {
	ensureVaultFolder,
	isValidVaultFolderPath,
	normalizeVaultFolderPath,
} from '../utils/imageStorage';
import { applyUiStyle, resolveUiStyle, type UiStyle } from '../utils/uiStyle';
import {
	activeGroupFolderPath,
	createGroup as createJournalGroup,
	ensureGroupFolder,
	getActiveGroup,
	getGroups,
	groupFolderPath,
	relocateGroupFolders,
	removeGroup as removeJournalGroup,
	renameGroup as renameJournalGroup,
	setActiveGroup,
	type GroupError,
} from '../utils/journalGroups';

const ENTIRE_VAULT = '__entire_vault__';
const SEPARATOR = '---separator---';
const DATE_FIELD_BASE_KEYS = [
	CREATION_ONLY_DATE_FIELD, 'date', 'Date', 'created', 'created_time',
	'created_at', 'publish_date', 'publishDate', 'custom',
];

function formatBytes(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
	return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export class JournalSettingTab extends PluginSettingTab {
	plugin: AppleJournalPlugin;

	constructor(app: App, plugin: AppleJournalPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();
		containerEl.addClass('aj-settings');

		const container = containerEl.createDiv({ cls: 'journal-settings-section' });
		new Setting(container).setName(strings.settings.title).setHeading();

		this.renderBasics(container);
		this.renderGroups(container);
		this.renderAppearance(container);
		this.renderTemplate(container);
		this.renderEditor(container);
		this.renderPhotos(container);
		this.renderMap(container);
		this.renderInteraction(container);
		this.renderMaintenance(container);
	}

	private createSection(parent: HTMLElement, title: string): HTMLElement {
		const section = parent.createDiv({ cls: 'journal-settings-section' });
		new Setting(section).setName(title).setHeading();
		return section;
	}

	private get currentFolder(): string {
		return this.plugin.settings.defaultFolderPath || this.plugin.settings.folderPath || '';
	}

	private async refreshView(): Promise<void> {
		if (this.plugin.view) await this.plugin.view.refresh();
	}

	private renderBasics(container: HTMLElement): void {
		const section = this.createSection(container, strings.settings.sectionBasics);

		new Setting(section)
			.setName(strings.settings.defaultFolder)
			.setDesc(strings.settings.defaultFolderDesc)
			.addDropdown((dropdown) => {
				dropdown.addOption('', strings.settings.selectFolderPlaceholder);
				dropdown.addOption(ENTIRE_VAULT, strings.settings.scanEntireVault);
				for (const folder of getAllFolders(this.app)) dropdown.addOption(folder.path, folder.path);
				dropdown.setValue(this.currentFolder);
				dropdown.onChange((value) => {
					void (async () => {
						const before = { ...this.plugin.settings };
						this.plugin.settings.defaultFolderPath = value || null;
						this.plugin.settings.folderPath = value;
						// Group folders live under the default folder: move them along
						// when the default folder changes.
						await relocateGroupFolders(this.app, before, this.plugin.settings);
						await this.plugin.saveSettings();
						await this.syncViewToActiveGroup();
						this.display();
					})();
				});
			});

		const folderForDate = (): string => {
			const path = this.currentFolder;
			return path && path !== ENTIRE_VAULT ? path : '';
		};
		const currentDateField = (): string => {
			const raw = this.plugin.settings.folderDateFields[folderForDate()];
			return raw === undefined || raw === '' ? CREATION_ONLY_DATE_FIELD : raw;
		};

		let customInput: HTMLInputElement | null = null;
		const removeCustomInput = () => {
			customInput?.remove();
			customInput = null;
		};

		const commitCustomField = async (folder: string) => {
			const value = customInput?.value.trim() ?? '';
			if (value) this.plugin.settings.folderDateFields[folder] = value;
			else delete this.plugin.settings.folderDateFields[folder];
			await this.plugin.saveSettings();
			await this.refreshView();
		};

		const showCustomInput = (folder: string, existingValue: string) => {
			removeCustomInput();
			const input = createEl('input', {
				type: 'text',
				cls: 'journal-settings-custom-input custom-date-field-input',
				placeholder: strings.settings.customFieldPlaceholder,
			});
			const standard = new Set(DATE_FIELD_BASE_KEYS);
			input.value = existingValue && !standard.has(existingValue) ? existingValue : '';
			dateFieldSetting.settingEl.appendChild(input);
			customInput = input;
			input.addEventListener('blur', () => void commitCustomField(folder));
			input.addEventListener('keydown', (event) => {
				if (event.key !== 'Enter') return;
				event.preventDefault();
				void commitCustomField(folder);
				input.blur();
			});
			input.focus();
		};

		const dateFieldSetting = new Setting(section)
			.setName(strings.settings.dateField)
			.setDesc(strings.settings.dateFieldDesc)
			.addDropdown((dropdown) => {
				dropdown.onChange((value) => {
					if (value === SEPARATOR) {
						renderDateField();
						return;
					}
					const folder = folderForDate();
					if (!folder) return;
					if (value === 'custom') {
						showCustomInput(folder, currentDateField());
						return;
					}
					removeCustomInput();
					this.plugin.settings.folderDateFields[folder] = value;
					void (async () => {
						await this.plugin.saveSettings();
						await this.refreshView();
					})();
				});
			});

		/** Rebuild the date-field options for the selected folder and sync the value. */
		const renderDateField = () => {
			const folder = folderForDate();
			dateFieldSetting.settingEl.classList.toggle('journal-settings-hidden', !folder);
			if (!folder) {
				removeCustomInput();
				return;
			}
			const select = dateFieldSetting.settingEl.querySelector('select');
			if (!select) return;
			const current = currentDateField();
			const base = new Set(DATE_FIELD_BASE_KEYS);
			const extra = Array.from(getFrontmatterFields(this.app, folder))
				.filter((field) => !base.has(field))
				.sort();

			select.empty();
			const add = (value: string, label: string) => select.add(new Option(label, value));
			add(CREATION_ONLY_DATE_FIELD, strings.settings.noSelection);
			add('date', 'Date');
			add('Date', 'Date');
			add('created', 'Created');
			add('created_time', strings.settings.dateFieldCreatedTime);
			add('created_at', strings.settings.dateFieldCreatedAt);
			add('publish_date', strings.settings.dateFieldPublishDate);
			add('publishDate', strings.settings.dateFieldPublishDate);
			if (extra.length > 0) {
				const separator = new Option('──────────', SEPARATOR);
				separator.disabled = true;
				select.add(separator);
				for (const field of extra) add(field, field);
			}
			add('custom', strings.settings.custom);

			const known = new Set([...DATE_FIELD_BASE_KEYS, ...extra]);
			if (known.has(current) && current !== 'custom') {
				select.value = current;
				removeCustomInput();
			} else {
				select.value = 'custom';
				showCustomInput(folder, current);
			}
		};

		renderDateField();
	}

	/**
	 * Journal groups: the current group (what the view shows), the list of
	 * groups with rename / remove, and a field to add a new group.
	 * Groups are folders inside the default folder: <default folder>/<group>.
	 */
	private renderGroups(container: HTMLElement): void {
		const section = this.createSection(container, strings.settings.sectionGroups);
		const settings = this.plugin.settings;

		new Setting(section)
			.setName(strings.settings.groupCurrent)
			.setDesc(strings.settings.groupCurrentDesc)
			.addDropdown((dropdown) => {
				for (const group of getGroups(settings)) dropdown.addOption(group, group);
				dropdown.setValue(getActiveGroup(settings));
				dropdown.onChange((value) => {
					void (async () => {
						if (!setActiveGroup(settings, value).ok) return;
						await this.plugin.saveSettings();
						await ensureGroupFolder(this.app, settings, value);
						await this.syncViewToActiveGroup();
						this.display();
					})();
				});
			});

		for (const group of getGroups(settings)) {
			const active = group === getActiveGroup(settings);
			const folder = groupFolderPath(settings, group);
			const desc = `${strings.settings.groupFolder(folder)}${active ? ` · ${strings.settings.groupActiveBadge}` : ''}`;
			let nameInput: TextComponent | null = null;
			new Setting(section)
				.setName(group)
				.setDesc(desc)
				.addText((text) => {
					nameInput = text;
					text.setValue(group).setPlaceholder(strings.settings.groupAddPlaceholder);
					text.inputEl.addEventListener('keydown', (event) => {
						if (event.key !== 'Enter') return;
						event.preventDefault();
						void this.handleRenameGroup(group, nameInput?.getValue() ?? '');
					});
				})
				.addButton((button) => {
					button
						.setButtonText(strings.settings.groupRename)
						.setTooltip(strings.settings.groupRename)
						.onClick(() => void this.handleRenameGroup(group, nameInput?.getValue() ?? ''));
				})
				.addButton((button) => {
					button
						.setButtonText(strings.settings.groupRemove)
						.setTooltip(strings.settings.groupRemove)
						.onClick(() => void this.handleRemoveGroup(group));
				});
		}

		let newNameInput: TextComponent | null = null;
		new Setting(section)
			.setName(strings.settings.groupAdd)
			.setDesc(strings.settings.groupAddDesc)
			.addText((text) => {
				newNameInput = text;
				text.setPlaceholder(strings.settings.groupAddPlaceholder);
				text.inputEl.addEventListener('keydown', (event) => {
					if (event.key !== 'Enter') return;
					event.preventDefault();
					void this.handleAddGroup(newNameInput?.getValue() ?? '');
				});
			})
			.addButton((button) => {
				button
					.setButtonText(strings.settings.groupAddButton)
					.setCta()
					.onClick(() => void this.handleAddGroup(newNameInput?.getValue() ?? ''));
			});
	}

	private groupErrorText(error?: GroupError): string {
		switch (error) {
			case 'exists': return strings.settings.groupExists;
			case 'notFound': return strings.settings.groupNotFound;
			case 'lastGroup': return strings.settings.groupLastOne;
			case 'renameFailed': return strings.settings.groupRenameFailed;
			case 'createFailed': return strings.settings.groupCreateFailed;
			case 'invalid':
			default:
				return strings.settings.groupInvalid;
		}
	}

	/** Point the open journal view at the current group's folder. */
	private async syncViewToActiveGroup(): Promise<void> {
		const path = activeGroupFolderPath(this.plugin.settings);
		if (this.plugin.view) {
			this.plugin.view.targetFolderPath = path;
			await this.refreshView();
		}
	}

	private async handleAddGroup(rawName: string): Promise<void> {
		const result = await createJournalGroup(this.app, this.plugin.settings, rawName);
		if (!result.ok) {
			new Notice(this.groupErrorText(result.error));
			return;
		}
		await this.plugin.saveSettings();
		new Notice(strings.settings.groupAdded(result.name ?? ''));
		this.display();
	}

	private async handleRenameGroup(oldName: string, rawName: string): Promise<void> {
		const result = await renameJournalGroup(this.app, this.plugin.settings, oldName, rawName);
		if (!result.ok) {
			new Notice(this.groupErrorText(result.error));
			return;
		}
		await this.plugin.saveSettings();
		if (result.name && result.name !== oldName) {
			new Notice(strings.settings.groupRenamed(result.name));
			await this.syncViewToActiveGroup();
		}
		this.display();
	}

	private async handleRemoveGroup(name: string): Promise<void> {
		const result = removeJournalGroup(this.plugin.settings, name);
		if (!result.ok) {
			new Notice(this.groupErrorText(result.error));
			return;
		}
		await this.plugin.saveSettings();
		new Notice(strings.settings.groupRemoved(name));
		await this.syncViewToActiveGroup();
		this.display();
	}

	private renderAppearance(container: HTMLElement): void {
		const section = this.createSection(container, strings.settings.sectionAppearance);

		new Setting(section)
			.setName(strings.settings.uiStyle)
			.setDesc(strings.settings.uiStyleDesc)
			.addDropdown((dropdown) => {
				dropdown.addOption('lucian', strings.settings.uiStyleLucian);
				dropdown.addOption('classic', strings.settings.uiStyleClassic);
				dropdown.setValue(resolveUiStyle(this.plugin.settings));
				dropdown.onChange((value) => {
					void (async () => {
						this.plugin.settings.uiStyle = value === 'classic' ? 'classic' : 'lucian';
						await this.plugin.saveSettings();
						applyUiStyle(this.plugin.settings.uiStyle as UiStyle);
						await this.refreshView();
					})();
				});
			});
	}

	private renderTemplate(container: HTMLElement): void {
		const section = this.createSection(container, strings.settings.sectionTemplate);

		const templateFileSetting = new Setting(section)
			.setName(strings.settings.templateFile)
			.setDesc(strings.settings.templateFileDesc)
			.addDropdown((dropdown) => {
				dropdown.onChange((value) => {
					void (async () => {
						this.plugin.settings.templatePath = value || null;
						await this.plugin.saveSettings();
					})();
				});
			});

		const refreshTemplateFiles = () => {
			const select = templateFileSetting.settingEl.querySelector('select');
			if (!select) return;
			const files = getMarkdownFilesInFolder(this.app, this.plugin.settings.templateFolderPath);
			select.empty();
			select.add(new Option(strings.settings.templateFileNone, ''));
			for (const file of files) select.add(new Option(file.path, file.path));
			const valid = !!this.plugin.settings.templatePath
				&& files.some((file) => file.path === this.plugin.settings.templatePath);
			select.value = valid ? this.plugin.settings.templatePath! : '';
		};

		new Setting(section)
			.setName(strings.settings.templateFolder)
			.setDesc(strings.settings.templateFolderDesc)
			.addDropdown((dropdown) => {
				dropdown.addOption('', strings.settings.templateNone);
				for (const folder of getAllFolders(this.app)) dropdown.addOption(folder.path, folder.path);
				dropdown.setValue(this.plugin.settings.templateFolderPath || '');
				dropdown.onChange((value) => {
					void (async () => {
						this.plugin.settings.templateFolderPath = value || null;
						this.plugin.settings.templatePath = null;
						await this.plugin.saveSettings();
						refreshTemplateFiles();
					})();
				});
			});

		// Setting order: folder then file. Obsidian appends in call order, so move file setting below folder.
		section.appendChild(templateFileSetting.settingEl);
		refreshTemplateFiles();
	}

	private addToggleSetting(
		section: HTMLElement,
		name: string,
		desc: string,
		getValue: () => boolean,
		setValue: (value: boolean) => Promise<void>,
		onChanged?: (value: boolean) => void
	): void {
		new Setting(section)
			.setName(name)
			.setDesc(desc)
			.addToggle((toggle) => {
				toggle.setValue(getValue()).onChange((value) => {
					void (async () => {
						await setValue(value);
						onChanged?.(value);
					})();
				});
			});
	}

	private renderEditor(container: HTMLElement): void {
		const section = this.createSection(container, strings.settings.sectionEditor);

		this.addToggleSetting(
			section,
			strings.settings.useJournalEditor,
			strings.settings.useJournalEditorDesc,
			() => this.plugin.settings.useJournalEditor !== false,
			async (value) => {
				this.plugin.settings.useJournalEditor = value;
				await this.plugin.saveSettings();
			}
		);

		this.addToggleSetting(
			section,
			strings.settings.editorImageLayout,
			strings.settings.editorImageLayoutDesc,
			() => this.plugin.settings.enableEditorImageLayout === true,
			async (value) => {
				this.plugin.settings.enableEditorImageLayout = value;
				await this.plugin.saveSettings();
			}
		);
	}

	private renderPhotos(container: HTMLElement): void {
		const section = this.createSection(container, strings.settings.sectionPhotos);
		let locationSetting: Setting | null = null;

		const currentFolder = (): string => {
			const normalized = normalizeVaultFolderPath(this.plugin.settings.imageFolderPath || '');
			return isValidVaultFolderPath(normalized) ? normalized : '';
		};
		const updateDescription = (): void => {
			const current = currentFolder();
			locationSetting?.setDesc(
				`${strings.settings.imageSaveLocationDesc}\n\n`
				+ `${strings.settings.imageSaveLocationCurrent}${current || strings.settings.imageSaveLocationRoot}`
			);
		};

		locationSetting = new Setting(section)
			.setName(strings.settings.imageSaveLocation)
			.setDesc(strings.settings.imageSaveLocationDesc)
			.addDropdown((dropdown) => {
				const folders = getAllFolders(this.app).filter(
					(folder) => !folder.path.split('/').some((segment) => segment.startsWith('.'))
				);
				const current = currentFolder();
				dropdown.addOption('', strings.settings.imageSaveLocationRoot);
				for (const folder of folders) dropdown.addOption(folder.path, folder.path);
				if (current && !folders.some((folder) => folder.path === current)) {
					dropdown.addOption(
						current,
						`${current} (${strings.settings.imageSaveLocationMissing})`
					);
				}
				dropdown.setValue(current);
				dropdown.onChange((value) => {
					void (async () => {
						this.plugin.settings.imageFolderPath = value;
						await this.plugin.saveSettings();
						updateDescription();
					})();
				});
			});
		updateDescription();

		let newFolderInput: { getValue(): string } | null = null;
		new Setting(section)
			.setName(strings.settings.imageSaveLocationNew)
			.setDesc(strings.settings.imageSaveLocationNewDesc)
			.addText((text) => {
				newFolderInput = text;
				text.setPlaceholder(strings.settings.imageSaveLocationNewPlaceholder);
			})
			.addButton((button) => {
				button.setButtonText(strings.settings.imageSaveLocationCreate).onClick(() => {
					void (async () => {
						const raw = newFolderInput?.getValue() ?? '';
						const folder = normalizeVaultFolderPath(raw);
						if (!raw.trim() || !folder || !isValidVaultFolderPath(folder)) {
							new Notice(strings.settings.imageSaveLocationInvalid);
							return;
						}
						const existing = this.app.vault.getAbstractFileByPath(folder);
						if (existing && !(existing instanceof TFolder)) {
							new Notice(strings.settings.imageSaveLocationExistsAsFile);
							return;
						}
						const ready = await ensureVaultFolder(this.app, folder);
						if (!ready) {
							new Notice(strings.settings.imageSaveLocationInvalid);
							return;
						}
						this.plugin.settings.imageFolderPath = folder;
						await this.plugin.saveSettings();
						new Notice(strings.settings.imageSaveLocationCreated);
						this.display();
					})();
				});
			});
	}

	private renderMap(container: HTMLElement): void {
		const section = this.createSection(container, strings.settings.sectionMap);
		let mapboxSetting: Setting | null = null;
		let amapSetting: Setting | null = null;

		const syncKeyVisibility = (provider: string) => {
			mapboxSetting?.settingEl.classList.toggle('journal-settings-hidden', provider !== 'mapbox');
			amapSetting?.settingEl.classList.toggle('journal-settings-hidden', provider !== 'amap');
		};

		new Setting(section)
			.setName(strings.settings.mapProvider)
			.setDesc(strings.settings.mapProviderDesc)
			.addDropdown((dropdown) => {
				dropdown.addOption('osm', strings.settings.mapProviderOsm);
				dropdown.addOption('mapbox', strings.settings.mapProviderMapbox);
				dropdown.addOption('amap', strings.settings.mapProviderAmap);
				dropdown.setValue(this.plugin.settings.mapProvider || 'osm');
				dropdown.onChange((value) => {
					void (async () => {
						this.plugin.settings.mapProvider = value as 'osm' | 'mapbox' | 'amap';
						await this.plugin.saveSettings();
						syncKeyVisibility(value);
						await this.refreshView();
					})();
				});
			});

		mapboxSetting = new Setting(section)
			.setName(strings.settings.mapApiKey)
			.setDesc(strings.settings.mapApiKeyDesc)
			.addText((text) => {
				text
					.setPlaceholder('pk....')
					.setValue(this.plugin.settings.mapboxApiKey || '')
					.onChange((value) => {
						void (async () => {
							this.plugin.settings.mapboxApiKey = value.trim();
							await this.plugin.saveSettings();
						})();
					});
			});

		amapSetting = new Setting(section)
			.setName(strings.settings.mapApiKeyAmap)
			.setDesc(strings.settings.mapApiKeyAmapDesc)
			.addText((text) => {
				text
					.setPlaceholder('高德 Web服务 Key')
					.setValue(this.plugin.settings.amapApiKey || '')
					.onChange((value) => {
						void (async () => {
							this.plugin.settings.amapApiKey = value.trim();
							await this.plugin.saveSettings();
						})();
					});
			});

		syncKeyVisibility(this.plugin.settings.mapProvider || 'osm');
		new Setting(section).setDesc(strings.settings.apiKeysEncryptedNote);
	}

	private renderInteraction(container: HTMLElement): void {
		const section = this.createSection(container, strings.settings.sectionInteraction);
		let toggleRef: { setTooltip: (tooltip: string) => unknown } | null = null;

		new Setting(section)
			.setName(strings.settings.openNoteMode)
			.setDesc(strings.settings.openNoteModeDesc)
			.addToggle((toggle) => {
				toggleRef = toggle;
				toggle
					.setValue(this.plugin.settings.openInNewTab)
					.setTooltip(this.plugin.settings.openInNewTab ? strings.settings.tooltipNewTab : strings.settings.tooltipCurrentTab)
					.onChange((value) => {
						void (async () => {
							this.plugin.settings.openInNewTab = value;
							await this.plugin.saveSettings();
							toggleRef?.setTooltip(value ? strings.settings.tooltipNewTab : strings.settings.tooltipCurrentTab);
						})();
					});
			})
			.addExtraButton((button) => {
				button
					.setIcon('info')
					.setTooltip(strings.settings.tooltipOpenMode)
					.onClick(() => {});
			});
	}

	private renderMaintenance(container: HTMLElement): void {
		const section = this.createSection(container, strings.settings.sectionMaintenance);
		const quotaNote = strings.settings.storageQuotaNote;
		const storageSetting = new Setting(section)
			.setName(strings.settings.storageUsage)
			.setDesc(`${strings.settings.storageUsageCalculating}\n\n${quotaNote}`);

		const renderStorageSize = () => {
			const promise = getStorage()?.getStorageSizeEstimate?.();
			if (!promise) return;
			void promise
				.then((size) => {
					if (!size) return;
					const entries = formatBytes(size.entriesBytes);
					const thumbnails = formatBytes(size.thumbnailsBytes);
					const total = formatBytes(size.totalBytes);
					storageSetting.setDesc(
						`${strings.settings.storageUsageEntries}: ${entries}, ${strings.settings.storageUsageThumbnails}: ${thumbnails}, ${strings.settings.storageUsageTotal}: ${total}\n\n${quotaNote}`
					);
				})
				.catch(() => storageSetting.setDesc(`${strings.settings.storageUsageError}\n\n${quotaNote}`));
		};
		renderStorageSize();

		new Setting(section)
			.setName(strings.settings.clearCache)
			.setDesc(strings.settings.clearCacheDesc)
			.addButton((button) => {
				button.setButtonText(strings.settings.clearCacheButton).onClick(() => {
					void (async () => {
						const storage = getStorage();
						if (!storage) {
							new Notice(strings.settings.cacheNotInitialized);
							return;
						}
						await storage.clear();
						thumbnailBlobCache.clear();
						await this.refreshView();
						new Notice(strings.settings.cacheCleared);
						renderStorageSize();
					})().catch(() => {});
				});
			});
	}
}
