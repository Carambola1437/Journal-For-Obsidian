import React, { memo, useRef } from 'react';
import { Notice } from 'obsidian';
import { strings } from '../i18n';
import { JournalEntry, formatDate } from '../utils/utils';
import { CONTENT } from '../constants';
import { JournalImageContainer } from './JournalImageContainer';
import { JournalCardMenu } from './JournalCardMenu';
import { MarkdownContent } from './MarkdownContent';
import { useJournalView, lastOpenedFilePathRef } from '../context/JournalViewContext';
import { openEntry } from '../utils/openEntry';
import { usePlaceNameDisplay } from '../hooks/usePlaceNameDisplay';
import { mapConfigFromSettings } from '../utils/placeNames';
import { Icon } from './ui/Icon';

interface JournalCardProps {
	entry: JournalEntry;
	/** When true in virtualized list, images render directly to avoid flicker */
	skipLazyLoad?: boolean;
}

export const JournalCard: React.FC<JournalCardProps> = memo(({ entry, skipLazyLoad = false }) => {
	const { app, plugin } = useJournalView();
	const cardRef = useRef<HTMLDivElement>(null);
	const mapConfig = mapConfigFromSettings(plugin?.settings);
	const locationDisplay = usePlaceNameDisplay(entry.location || '', mapConfig);

	const handleCardClick = async (e: React.MouseEvent) => {
		const target = e.target as HTMLElement;
		// Images and the menu have their own handlers.
		if (target.closest('.journal-image-container, .journal-card-menu-button, .journal-card-menu')) return;

		lastOpenedFilePathRef.current = entry.file.path;
		try {
			await openEntry(app, entry.file, plugin?.settings);
		} catch {
			// Silent on open failure
		}
	};

	return (
		<div ref={cardRef} className="journal-card" onClick={(e) => void handleCardClick(e)}>
			{/* Images */}
			{entry.images.length > 0 && (
				<JournalImageContainer
					images={entry.images.slice(0, CONTENT.MAX_IMAGES_PER_CARD)}
					totalImages={entry.images.length}
					allImages={entry.images}
					skipLazyLoad={skipLazyLoad}
				/>
			)}

			{/* Title */}
			{entry.title && (
				<h3 className="journal-title">{entry.title}</h3>
			)}

			{/* Apple Journal–style weather / location details */}
			{(entry.weather || entry.location) && (
				<div className="journal-entry-meta">
					{entry.weather && (
						<span className="journal-meta-item" title={strings.entry.weather}>
							<Icon name="sun" size={13} />
							{entry.weather}
						</span>
					)}
					{locationDisplay && (
						<span className="journal-meta-item" title={strings.entry.location}>
							<Icon name="pin" size={13} />
							{locationDisplay}
						</span>
					)}
				</div>
			)}

			{/* Content preview */}
			<div className="journal-content">
				<MarkdownContent
					app={app}
					markdown={entry.preview}
					sourcePath={entry.file.path}
					className="journal-preview"
				/>
			</div>

			{/* Date and menu button container */}
			<div className="journal-date-container">
				<div className="journal-date">{formatDate(entry.date)}</div>
				<JournalCardMenu
					app={app}
					entry={entry}
					onDelete={() => {
						void (async () => {
							try {
								await app.fileManager.trashFile(entry.file);
								// After delete, real-time update will handle it
							} catch {
								new Notice(strings.card.deleteFailed);
							}
						})();
					}}
				/>
			</div>
		</div>
	);
}, (prevProps, nextProps) => {
	// Custom compare: re-render only when key props change
	return (
		prevProps.entry.file.path === nextProps.entry.file.path &&
		prevProps.entry.file.stat.mtime === nextProps.entry.file.stat.mtime &&
		prevProps.entry.title === nextProps.entry.title &&
		prevProps.entry.preview === nextProps.entry.preview &&
		prevProps.entry.weather === nextProps.entry.weather &&
		prevProps.entry.location === nextProps.entry.location &&
		prevProps.entry.images.length === nextProps.entry.images.length &&
		prevProps.entry.images.every((img, index) => {
			const next = nextProps.entry.images[index];
			return next && img.path === next.path && img.mtime === next.mtime;
		}) &&
		prevProps.entry.date.getTime() === nextProps.entry.date.getTime()
	);
});
