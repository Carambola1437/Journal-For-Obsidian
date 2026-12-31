import { App, Modal, TFile } from 'obsidian';
import { strings } from '../i18n';

const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico'];

/**
 * Multi-select modal for adding photos to a journal entry.
 * Lists every image in the vault with a small thumbnail and a search box.
 */
export class ImagePickerModal extends Modal {
	private onPick: (paths: string[]) => void;
	private selected = new Set<string>();
	private query = '';

	constructor(app: App, onPick: (paths: string[]) => void) {
		super(app);
		this.onPick = onPick;
	}

	onOpen(): void {
		this.setTitle(strings.entryEditor.pickImages);
		this.contentEl.empty();
		this.contentEl.addClass('aj-image-picker');

		const search = this.contentEl.createEl('input', {
			type: 'text',
			placeholder: strings.entryEditor.pickImages,
			cls: 'aj-image-picker-search',
		});
		search.addEventListener('input', () => {
			this.query = search.value.toLowerCase().trim();
			this.renderList();
		});

		const list = this.contentEl.createDiv({ cls: 'aj-image-picker-list' });
		list.dataset.role = 'list';

		const buttons = this.contentEl.createDiv({ cls: 'modal-button-container' });
		buttons
			.createEl('button', { text: strings.common.cancel })
			.addEventListener('click', () => this.close());
		buttons
			.createEl('button', { text: strings.entryEditor.addSelected, cls: 'mod-cta' })
			.addEventListener('click', () => {
				this.onPick(Array.from(this.selected));
				this.close();
			});

		this.renderList();
		search.focus();
	}

	private renderList(): void {
		const list = this.contentEl.querySelector<HTMLElement>('[data-role="list"]');
		if (!list) return;
		list.empty();

		const files = this.app.vault.getFiles()
			.filter((file) => IMAGE_EXTENSIONS.includes(file.extension.toLowerCase()))
			.filter((file) => !this.query || file.path.toLowerCase().includes(this.query))
			.sort((a, b) => a.path.localeCompare(b.path));

		if (files.length === 0) {
			list.createEl('p', { text: strings.entryEditor.noImages, cls: 'aj-image-picker-empty' });
			return;
		}

		for (const file of files) {
			const item = list.createDiv({ cls: 'aj-image-picker-item' });
			const label = item.createEl('label', { cls: 'aj-image-picker-label' });

			const checkbox = label.createEl('input', { type: 'checkbox' });
			checkbox.checked = this.selected.has(file.path);
			checkbox.addEventListener('change', () => {
				if (checkbox.checked) this.selected.add(file.path);
				else this.selected.delete(file.path);
			});

			try {
				const img = label.createEl('img', {
					cls: 'aj-image-picker-thumb',
					attr: { src: this.app.vault.getResourcePath(file), alt: file.basename },
				});
				img.loading = 'lazy';
			} catch {
				// Resource path can fail for deleted files; skip the thumbnail.
			}
			label.createSpan({ text: file.path, cls: 'aj-image-picker-name' });
		}
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
