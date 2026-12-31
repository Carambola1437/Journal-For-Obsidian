import React from 'react';
import { useJournalView } from '../context/JournalViewContext';
import { strings } from '../i18n';
import { createNewEntry } from '../utils/createEntry';

interface JournalEmptyStateProps {
	refresh?: () => Promise<void> | void;
}

export const JournalEmptyState: React.FC<JournalEmptyStateProps> = ({ refresh }) => {
	const { app, plugin, targetFolderPath } = useJournalView();

	const handleStart = async () => {
		const file = await createNewEntry(app, plugin, targetFolderPath);
		if (file) {
			setTimeout(() => void refresh?.(), 500);
		}
	};

	return (
		<div className="journal-welcome">
			<div className="journal-welcome-card">
				<div className="journal-welcome-mark" aria-hidden="true">J</div>
				<h2>{strings.emptyState.welcomeTitle}</h2>
				<p>{strings.emptyState.noEntries}</p>
				<button className="journal-welcome-button" onClick={() => void handleStart()}>
					{strings.emptyState.startScan}
				</button>
			</div>
		</div>
	);
};
