import { App, Modal } from 'obsidian';
import { strings } from '../i18n';
import { iconSvgMarkup } from '../components/ui/Icon';
import { AUDIO_EXTENSIONS } from './noteFormat';

/**
 * Multi-select modal for attaching audio files that already live in the vault.
 * Lists every audio file with a waveform icon and a search box.
 */
export class AudioPickerModal extends Modal {
	private onPick: (paths: string[]) => void;
	private selected = new Set<string>();
	private query = '';

	constructor(app: App, onPick: (paths: string[]) => void) {
		super(app);
		this.onPick = onPick;
	}

	onOpen(): void {
		// A modal instance can be reopened; never keep stale selection or search.
		this.selected.clear();
		this.query = '';
		this.setTitle(strings.entryEditor.pickAudioTitle);
		this.contentEl.empty();
		this.contentEl.addClass('aj-image-picker');
		this.contentEl.addClass('aj-audio-picker');

		const search = this.contentEl.createEl('input', {
			type: 'text',
			placeholder: strings.entryEditor.pickAudioTitle,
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
			.filter((file) => AUDIO_EXTENSIONS.has(file.extension.toLowerCase()))
			.filter((file) => !this.query || file.path.toLowerCase().includes(this.query))
			.sort((a, b) => a.path.localeCompare(b.path));

		if (files.length === 0) {
			list.createEl('p', { text: strings.entryEditor.noAudioFiles, cls: 'aj-image-picker-empty' });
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

			const icon = label.createSpan({ cls: 'aj-image-picker-thumb aj-audio-picker-icon' });
			icon.innerHTML = iconSvgMarkup('audio-lines', 18);

			label.createSpan({ text: file.path, cls: 'aj-image-picker-name' });
		}
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
