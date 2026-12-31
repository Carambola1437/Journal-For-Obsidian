import React, { useRef, useState } from 'react';
import { App, Notice } from 'obsidian';
import { strings } from '../../i18n';
import { Icon } from '../ui/Icon';
import { imageLinkTarget } from '../../utils/noteFormat';
import { pickImages, resolveImageUrl } from '../../utils/imageLinks';
import { importDeviceImages } from '../../utils/deviceImageImport';

interface EntryGalleryProps {
	app: App;
	sourcePath: string;
	/** Vault-relative folder for newly imported photos; empty = vault root. */
	imageFolder?: string;
	images: string[];
	onChange: (next: string[]) => void;
}

/** Photo section for the entry editor: photos are grouped here, above the prose. */
export const EntryGallery: React.FC<EntryGalleryProps> = ({ app, sourcePath, imageFolder = '', images, onChange }) => {
	const [importing, setImporting] = useState<{ done: number; total: number } | null>(null);
	// Always append to the latest image list even if the user edits while an import runs.
	const imagesRef = useRef(images);
	imagesRef.current = images;
	const busy = importing !== null;

	const addVaultImages = () => {
		if (busy) return;
		pickImages(app, (links) => onChange([...imagesRef.current, ...links]));
	};

	const handleDeviceFiles = async (event: React.ChangeEvent<HTMLInputElement>) => {
		const files = Array.from(event.target.files ?? []);
		// Reset so the same photo can be chosen again later.
		event.target.value = '';
		if (files.length === 0) return;
		setImporting({ done: 0, total: files.length });
		try {
			const result = await importDeviceImages(app, files, imageFolder, (done, total) => {
				setImporting({ done, total });
			});
			if (result.links.length > 0) {
				onChange([...imagesRef.current, ...result.links]);
			}
			if (result.failed > 0) {
				new Notice(strings.entryEditor.importFailed);
			}
		} catch {
			new Notice(strings.entryEditor.importFailed);
		} finally {
			setImporting(null);
		}
	};

	const move = (index: number, direction: -1 | 1) => {
		const target = index + direction;
		if (target < 0 || target >= images.length) return;
		const next = [...images];
		[next[index], next[target]] = [next[target], next[index]];
		onChange(next);
	};

	const albumInput = (
		<input
			type="file"
			accept="image/*"
			multiple
			className="aj-file-input"
			disabled={busy}
			onChange={(event) => void handleDeviceFiles(event)}
		/>
	);

	return (
		<section className="aj-photo-section">
			<div className="aj-section-heading">
				<h2>
					{strings.entryEditor.photos}
					{images.length > 0 && <span className="aj-count">{images.length}</span>}
				</h2>
				{images.length > 0 && (
					<div className="aj-photo-actions">
						<label className={`aj-add-photo-button aj-import-photo-button${busy ? ' is-busy' : ''}`} title={strings.entryEditor.importFromDevice}>
							{albumInput}
							<Icon name="image" size={15} />
							{strings.entryEditor.importFromDevice}
						</label>
						<button
							type="button"
							className="aj-add-photo-button aj-vault-photo-button"
							onClick={addVaultImages}
							disabled={busy}
						>
							<Icon name="plus" size={15} strokeWidth={2.2} />
							{strings.entryEditor.addFromVault}
						</button>
					</div>
				)}
			</div>

			{busy && (
				<div className="aj-photo-importing" role="status" aria-live="polite">
					<span className="aj-spinner" />
					{strings.entryEditor.importingPhotos(importing.total)}
					<span className="aj-photo-progress">{importing.done}/{importing.total}</span>
				</div>
			)}

			{images.length === 0 ? (
				<div className="aj-photo-empty">
					<span className="aj-photo-empty-icon"><Icon name="image" size={26} /></span>
					<span>{strings.entryEditor.noImages}</span>
					<label className={`aj-photo-empty-primary${busy ? ' is-busy' : ''}`}>
						{albumInput}
						<Icon name="image" size={15} />
						{strings.entryEditor.importFromDevice}
					</label>
					<button type="button" className="aj-photo-empty-secondary" onClick={addVaultImages} disabled={busy}>
						{strings.entryEditor.addFromVault}
					</button>
				</div>
			) : (
				<div className="aj-photo-grid">
					{images.map((link, index) => {
						const url = resolveImageUrl(app, link, sourcePath);
						return (
							<figure className="aj-photo-item" key={`${link}-${index}`}>
								{url
									? <img src={url} alt={imageLinkTarget(link)} loading="lazy" draggable={false} />
									: <div className="aj-photo-broken"><Icon name="image" size={22} /></div>}
								<figcaption className="aj-photo-controls">
									<button
										type="button"
										title={strings.entryEditor.moveLeft}
										aria-label={strings.entryEditor.moveLeft}
										onClick={() => move(index, -1)}
										disabled={index === 0}
									>
										<Icon name="chevron-left" size={14} />
									</button>
									<button
										type="button"
										className="is-danger"
										title={strings.entryEditor.removePhoto}
										aria-label={strings.entryEditor.removePhoto}
										onClick={() => onChange(images.filter((_, i) => i !== index))}
									>
										<Icon name="trash" size={13} />
									</button>
									<button
										type="button"
										title={strings.entryEditor.moveRight}
										aria-label={strings.entryEditor.moveRight}
										onClick={() => move(index, 1)}
										disabled={index === images.length - 1}
									>
										<Icon name="chevron-right" size={14} />
									</button>
								</figcaption>
							</figure>
						);
					})}
				</div>
			)}
		</section>
	);
};
