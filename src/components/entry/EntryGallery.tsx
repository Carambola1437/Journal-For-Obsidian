import React, { useEffect, useRef, useState } from 'react';
import { App, Notice } from 'obsidian';
import { strings } from '../../i18n';
import { Icon } from '../ui/Icon';
import { imageLinkTarget, makeAudioLink } from '../../utils/noteFormat';
import { pickImages, resolveImageUrl } from '../../utils/imageLinks';
import { importDeviceImages } from '../../utils/deviceImageImport';
import { importAudioFiles } from '../../utils/audioFileImport';
import { openImageLightbox } from '../../utils/imageLightbox';
import { AudioRecorderModal } from '../../utils/AudioRecorderModal';
import { AudioPickerModal } from '../../utils/AudioPickerModal';
import { EntryAudioList } from './EntryAudioList';

interface EntryGalleryProps {
	app: App;
	sourcePath: string;
	/** Vault-relative folder for newly imported photos; empty = vault root. */
	imageFolder?: string;
	images: string[];
	onChange: (next: string[]) => void;
	/** Audio attachment embeds shown below the photos. */
	audio?: string[];
	onAudioChange?: (next: string[]) => void;
}

const EMPTY_AUDIO: string[] = [];
const NOOP_AUDIO_CHANGE = (_next: string[]) => {};

/** Photo section for the entry editor: photos are grouped here, above the prose. */
export const EntryGallery: React.FC<EntryGalleryProps> = ({
	app,
	sourcePath,
	imageFolder = '',
	images,
	onChange,
	audio = EMPTY_AUDIO,
	onAudioChange = NOOP_AUDIO_CHANGE,
}) => {
	const [importing, setImporting] = useState<{ done: number; total: number } | null>(null);
	const [audioImporting, setAudioImporting] = useState<{ done: number; total: number } | null>(null);
	const [importMenuOpen, setImportMenuOpen] = useState(false);
	const [recordMenuOpen, setRecordMenuOpen] = useState(false);
	const importMenuRef = useRef<HTMLDivElement>(null);
	const recordMenuRef = useRef<HTMLDivElement>(null);
	const albumInputRef = useRef<HTMLInputElement>(null);
	const audioInputRef = useRef<HTMLInputElement>(null);
	// Always append to the latest image list even if the user edits while an import runs.
	const imagesRef = useRef(images);
	imagesRef.current = images;
	// Same for recordings: append to the newest audio list, not a stale closure.
	const audioRef = useRef(audio);
	audioRef.current = audio;
	const onAudioChangeRef = useRef(onAudioChange);
	onAudioChangeRef.current = onAudioChange;
	const busy = importing !== null || audioImporting !== null;

	// The merged import button opens a small menu with the two import choices;
	// close it on outside click or Escape.
	useEffect(() => {
		if (!importMenuOpen) return;
		const onPointerDown = (event: MouseEvent | TouchEvent) => {
			if (importMenuRef.current && !importMenuRef.current.contains(event.target as Node)) {
				setImportMenuOpen(false);
			}
		};
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === 'Escape') setImportMenuOpen(false);
		};
		document.addEventListener('mousedown', onPointerDown);
		document.addEventListener('touchstart', onPointerDown);
		document.addEventListener('keydown', onKeyDown);
		return () => {
			document.removeEventListener('mousedown', onPointerDown);
			document.removeEventListener('touchstart', onPointerDown);
			document.removeEventListener('keydown', onKeyDown);
		};
	}, [importMenuOpen]);

	// The record button opens the audio menu (record / import / from vault);
	// close it on outside click or Escape as well.
	useEffect(() => {
		if (!recordMenuOpen) return;
		const onPointerDown = (event: MouseEvent | TouchEvent) => {
			if (recordMenuRef.current && !recordMenuRef.current.contains(event.target as Node)) {
				setRecordMenuOpen(false);
			}
		};
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === 'Escape') setRecordMenuOpen(false);
		};
		document.addEventListener('mousedown', onPointerDown);
		document.addEventListener('touchstart', onPointerDown);
		document.addEventListener('keydown', onKeyDown);
		return () => {
			document.removeEventListener('mousedown', onPointerDown);
			document.removeEventListener('touchstart', onPointerDown);
			document.removeEventListener('keydown', onKeyDown);
		};
	}, [recordMenuOpen]);

	useEffect(() => {
		if (busy) {
			setImportMenuOpen(false);
			setRecordMenuOpen(false);
		}
	}, [busy]);

	const addVaultImages = () => {
		if (busy) return;
		setImportMenuOpen(false);
		pickImages(app, (links) => onChange([...imagesRef.current, ...links]));
	};

	const openRecorder = () => {
		setImportMenuOpen(false);
		setRecordMenuOpen(false);
		new AudioRecorderModal(app, {
			folder: imageFolder,
			onSaved: (link) => onAudioChangeRef.current([...audioRef.current, link]),
		}).open();
	};

	const pickVaultAudio = () => {
		if (busy) return;
		setImportMenuOpen(false);
		setRecordMenuOpen(false);
		new AudioPickerModal(app, (paths) => {
			if (paths.length) {
				onAudioChangeRef.current([...audioRef.current, ...paths.map(makeAudioLink)]);
			}
		}).open();
	};

	const handleDeviceFiles = async (event: React.ChangeEvent<HTMLInputElement>) => {
		const files = Array.from(event.target.files ?? []);
		// Reset so the same photo can be chosen again later.
		event.target.value = '';
		setImportMenuOpen(false);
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

	const handleAudioFiles = async (event: React.ChangeEvent<HTMLInputElement>) => {
		const files = Array.from(event.target.files ?? []);
		// Reset so the same audio file can be chosen again later.
		event.target.value = '';
		setRecordMenuOpen(false);
		if (files.length === 0) return;
		setAudioImporting({ done: 0, total: files.length });
		try {
			const result = await importAudioFiles(app, files, imageFolder, (done, total) => {
				setAudioImporting({ done, total });
			});
			if (result.links.length > 0) {
				onAudioChangeRef.current([...audioRef.current, ...result.links]);
			}
			if (result.failed > 0) {
				new Notice(strings.entryEditor.importAudioFailed);
			}
		} catch {
			new Notice(strings.entryEditor.importAudioFailed);
		} finally {
			setAudioImporting(null);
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

	// Hidden picker behind the "From album" item of the merged import menu.
	const menuAlbumInput = (
		<input
			ref={albumInputRef}
			type="file"
			accept="image/*"
			multiple
			className="aj-file-input"
			disabled={busy}
			onChange={(event) => void handleDeviceFiles(event)}
		/>
	);

	// Hidden picker behind the "Import audio" item of the audio menu. It stays
	// mounted so the menu item can trigger it whenever it is chosen.
	const audioInput = (
		<input
			ref={audioInputRef}
			type="file"
			accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.oga,.opus,.flac,.webm,.aiff,.aif,.amr,.wma,.mka,.caf"
			multiple
			className="aj-file-input"
			disabled={busy}
			onChange={(event) => void handleAudioFiles(event)}
		/>
	);

	return (
		<section className="aj-photo-section">
			{/* The heading row is always rendered so a recording can be added
			    even when the entry has no photos yet. */}
			<div className="aj-section-heading">
				<div className="aj-photo-actions">
					{audioInput}
					{images.length > 0 && menuAlbumInput}
					<div className="aj-import-menu-wrap" ref={recordMenuRef}>
						<button
							type="button"
							className="aj-add-photo-button aj-record-trigger"
							title={strings.entryEditor.addAudio}
							aria-label={strings.entryEditor.addAudio}
							aria-haspopup="menu"
							aria-expanded={recordMenuOpen}
							onClick={() => {
								setImportMenuOpen(false);
								setRecordMenuOpen((open) => !open);
							}}
							disabled={busy}
						>
							<Icon name="mic" size={16} />
						</button>
						{recordMenuOpen && (
							<div
								className="aj-import-menu aj-record-menu"
								role="menu"
								aria-label={strings.entryEditor.addAudio}
							>
								<button
									type="button"
									role="menuitem"
									className="aj-import-menu-item"
									onClick={openRecorder}
									disabled={busy}
								>
									<Icon name="mic" size={15} />
									<span>{strings.entryEditor.recordAudio}</span>
								</button>
								<button
									type="button"
									role="menuitem"
									className="aj-import-menu-item"
									onClick={() => {
										setRecordMenuOpen(false);
										audioInputRef.current?.click();
									}}
									disabled={busy}
								>
									<Icon name="audio-lines" size={15} />
									<span>{strings.entryEditor.importAudio}</span>
								</button>
								<button
									type="button"
									role="menuitem"
									className="aj-import-menu-item"
									onClick={pickVaultAudio}
									disabled={busy}
								>
									<Icon name="book" size={15} />
									<span>{strings.entryEditor.addFromVault}</span>
								</button>
							</div>
						)}
					</div>
					{images.length > 0 && (
						<div className="aj-import-menu-wrap" ref={importMenuRef}>
							<button
								type="button"
								className="aj-add-photo-button aj-import-trigger"
								title={strings.entryEditor.addPhotos}
								aria-label={strings.entryEditor.addPhotos}
								aria-haspopup="menu"
								aria-expanded={importMenuOpen}
								onClick={() => {
									setRecordMenuOpen(false);
									setImportMenuOpen((open) => !open);
								}}
								disabled={busy}
							>
								<Icon name="image-plus" size={16} />
							</button>
							{importMenuOpen && (
								<div className="aj-import-menu" role="menu" aria-label={strings.entryEditor.addPhotos}>
									<button
										type="button"
										role="menuitem"
										className="aj-import-menu-item"
										onClick={() => {
											setImportMenuOpen(false);
											albumInputRef.current?.click();
										}}
									>
										<Icon name="image" size={15} />
										<span>{strings.entryEditor.importFromDevice}</span>
									</button>
									<button
										type="button"
										role="menuitem"
										className="aj-import-menu-item"
										onClick={addVaultImages}
										disabled={busy}
									>
										<Icon name="plus" size={15} strokeWidth={2.2} />
										<span>{strings.entryEditor.addFromVault}</span>
									</button>
								</div>
							)}
						</div>
					)}
				</div>
			</div>

			{importing !== null && (
				<div className="aj-photo-importing" role="status" aria-live="polite">
					<span className="aj-spinner" />
					{strings.entryEditor.importingPhotos(importing.total)}
					<span className="aj-photo-progress">{importing.done}/{importing.total}</span>
				</div>
			)}

			{audioImporting !== null && (
				<div className="aj-photo-importing" role="status" aria-live="polite">
					<span className="aj-spinner" />
					{strings.entryEditor.importingAudio(audioImporting.total)}
					<span className="aj-photo-progress">{audioImporting.done}/{audioImporting.total}</span>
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
						const alt = imageLinkTarget(link);
						const openPreview = (origin?: Element | DOMRect | null) => {
							if (url) openImageLightbox(url, alt, origin);
						};
						return (
							<figure className="aj-photo-item" key={`${link}-${index}`}>
								{url
									? (
										<img
											src={url}
											alt={alt}
											loading="lazy"
											draggable={false}
											role="button"
											tabIndex={0}
											aria-label={`${strings.entryEditor.viewImage}: ${alt}`}
											onClick={(event) => {
												event.preventDefault();
												event.stopPropagation();
												openPreview(event.currentTarget);
											}}
											onKeyDown={(event) => {
												if (event.key !== 'Enter' && event.key !== ' ') return;
												event.preventDefault();
												openPreview(event.currentTarget);
											}}
										/>
									)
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

			<EntryAudioList
				app={app}
				sourcePath={sourcePath}
				audio={audio}
				onChange={onAudioChange}
			/>
		</section>
	);
};
