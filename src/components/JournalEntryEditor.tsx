import React, { useEffect, useMemo, useRef, useState } from 'react';
import { App, TFile } from 'obsidian';
import { strings } from '../i18n';
import type { JournalViewPluginLike } from '../types';
import { mapConfigFromSettings } from '../utils/placeNames';
import { useJournalDraft } from '../hooks/useJournalDraft';
import { EntryMetaFields } from './entry/EntryMetaFields';
import { EntryGallery } from './entry/EntryGallery';
import { MarkdownLiveEditor, type MarkdownLiveEditorHandle } from './MarkdownLiveEditor';
import { Icon, type IconName } from './ui/Icon';
import { loadPhotoMetadataCandidates, type PhotoMetadataCandidate } from '../utils/photoMetadata';

interface JournalEntryEditorProps {
	app: App;
	file: TFile;
	plugin?: JournalViewPluginLike | null;
	onOpenMarkdown: () => void;
}

interface FormatButton {
	icon: IconName;
	title: string;
	before: string;
	after: string;
	placeholder: string;
}

const FORMAT_BUTTONS: FormatButton[] = [
	{ icon: 'bold', title: strings.entryEditor.bold, before: '**', after: '**', placeholder: 'bold text' },
	{ icon: 'italic', title: strings.entryEditor.italic, before: '*', after: '*', placeholder: 'italic text' },
	{ icon: 'heading', title: strings.entryEditor.heading, before: '## ', after: '', placeholder: 'Heading' },
	{ icon: 'link', title: strings.entryEditor.link, before: '[', after: '](url)', placeholder: 'link text' },
	{ icon: 'list', title: strings.entryEditor.list, before: '- ', after: '', placeholder: 'List item' },
	{ icon: 'quote', title: strings.entryEditor.quote, before: '> ', after: '', placeholder: 'Quote' },
	{ icon: 'code', title: strings.entryEditor.code, before: '`', after: '`', placeholder: 'code' },
];

/**
 * Apple Journal–style entry editor.
 *
 * Photos stay grouped above the prose; the writing area is a single-pane
 * Markdown Live Preview editor. Draft state and autosave live in
 * `useJournalDraft`, map fields and photo UI are separate components.
 */
export const JournalEntryEditor: React.FC<JournalEntryEditorProps> = ({ app, file, plugin, onOpenMarkdown }) => {
	const mapConfig = mapConfigFromSettings(plugin?.settings);
	const {
		draft,
		patch,
		status,
		resolvingLocation,
		commitLocationName,
		applyLocation,
	} = useJournalDraft(app, file, mapConfig);
	const editorRef = useRef<MarkdownLiveEditorHandle>(null);
	const [photoMeta, setPhotoMeta] = useState<PhotoMetadataCandidate[]>([]);

	// Detect capture time / GPS from the entry's photos. These are only offered
	// as optional shortcuts inside the date and location pickers — never applied
	// automatically to the journal fields.
	useEffect(() => {
		let cancelled = false;
		const images = draft.images;
		if (images.length === 0) {
			setPhotoMeta([]);
			return;
		}
		void loadPhotoMetadataCandidates(app, images, file.path)
			.then((list) => {
				if (!cancelled) setPhotoMeta(list);
			})
			.catch(() => {
				if (!cancelled) setPhotoMeta([]);
			});
		return () => {
			cancelled = true;
		};
	}, [app, file, draft.images]);

	const photoTimes = useMemo(
		() => photoMeta
			.filter((item) => !!item.date)
			.map((item) => ({ name: item.name, date: item.date as string, time: item.time, url: item.url })),
		[photoMeta]
	);
	const photoLocations = useMemo(
		() => photoMeta
			.filter((item) => item.lat !== undefined && item.lon !== undefined)
			.map((item) => ({ name: item.name, lat: item.lat as number, lon: item.lon as number, url: item.url })),
		[photoMeta]
	);

	return (
		<div className="aj-entry-editor">
			<div className="aj-entry-topbar">
				<div className={`aj-save-state is-${status}`} role="status" aria-live="polite">
					{status === 'saving' && <><span className="aj-spinner" />{strings.entryEditor.saving}</>}
					{status === 'saved' && <><Icon name="check" size={14} />{strings.entryEditor.saved}</>}
					{status === 'error' && <><Icon name="clock" size={14} />{strings.entryEditor.saveFailed}</>}
				</div>
				<button
					type="button"
					className="aj-entry-text-button"
					onClick={onOpenMarkdown}
					title={strings.entryEditor.openMarkdown}
				>
					<Icon name="external" size={14} />
					{strings.entryEditor.openMarkdown}
				</button>
			</div>

			<EntryMetaFields
				app={app}
				mapConfig={mapConfig}
				title={draft.title}
				date={draft.date}
				weather={draft.weather}
				location={draft.location}
				locationName={draft.locationName}
				resolvingLocation={resolvingLocation}
				photoTimes={photoTimes}
				photoLocations={photoLocations}
				onTitleChange={(value) => patch({ title: value })}
				onDateChange={(value) => patch({ date: value })}
				onWeatherChange={(value) => patch({ weather: value })}
				onLocationNameChange={(value) => patch({ locationName: value })}
				onLocationBlur={() => void commitLocationName(draft.locationName)}
				onLocationPick={applyLocation}
			/>

			<EntryGallery
				app={app}
				sourcePath={file.path}
				imageFolder={plugin?.settings?.imageFolderPath || ''}
				images={draft.images}
				onChange={(images) => patch({ images })}
				audio={draft.audio}
				onAudioChange={(audio) => patch({ audio })}
			/>

			<section className="aj-writing-section">
				<div className="aj-writing-toolbar">
					<span className="aj-writing-label"><Icon name="pen" size={14} />{strings.entryEditor.write}</span>
					<div className="aj-format-buttons">
						{FORMAT_BUTTONS.map((button) => (
							<button
								type="button"
								key={button.title}
								title={button.title}
								aria-label={button.title}
								onClick={() => editorRef.current?.insert(button.before, button.after, button.placeholder)}
							>
								<Icon name={button.icon} size={16} />
							</button>
						))}
					</div>
				</div>
				<div className="aj-writing-body">
					<MarkdownLiveEditor
						ref={editorRef}
						value={draft.text}
						onChange={(text) => patch({ text })}
						placeholderText={strings.entryEditor.writePlaceholder}
					/>
				</div>
			</section>
		</div>
	);
};
