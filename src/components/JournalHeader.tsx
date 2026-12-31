import React from 'react';
import { useJournalView } from '../context/JournalViewContext';
import { useJournalData } from '../context/JournalDataContext';
import { useJournalViewMode, type JournalViewMode } from '../context/JournalViewModeContext';
import { strings } from '../i18n';
import { createNewEntry } from '../utils/createEntry';
import { Icon } from './ui/Icon';

const MODES: Array<{ mode: JournalViewMode; icon: 'list' | 'calendar' | 'map'; label: string }> = [
	{ mode: 'list', icon: 'list', label: strings.view.listMode },
	{ mode: 'calendar', icon: 'calendar', label: strings.view.calendarMode },
	{ mode: 'map', icon: 'map', label: strings.view.mapMode },
];

export const JournalHeader: React.FC = () => {
	const { app, plugin, targetFolderPath } = useJournalView();
	const { refresh } = useJournalData();
	const { viewMode, setViewMode } = useJournalViewMode();

	const handleCreateEntry = async () => {
		const file = await createNewEntry(app, plugin, targetFolderPath);
		if (file) setTimeout(() => void refresh(), 500);
	};

	return (
		<header className="journal-header">
			<div className="journal-header-main">
				<h1 className="journal-title-header">{strings.view.title}</h1>
				<div className="journal-header-date">{strings.formatDate(new Date())}</div>
			</div>
			<div className="journal-header-actions">
				<div className="journal-segmented" role="tablist" aria-label={strings.view.title}>
					{MODES.map(({ mode, icon, label }) => (
						<button
							key={mode}
							type="button"
							role="tab"
							aria-selected={viewMode === mode}
							className={`journal-segmented-item ${viewMode === mode ? 'is-active' : ''}`}
							onClick={() => setViewMode(mode)}
							title={label}
						>
							<Icon name={icon} size={16} />
							<span>{label}</span>
						</button>
					))}
				</div>
				<button
					type="button"
					className="journal-new-entry-button"
					onClick={() => void handleCreateEntry()}
					aria-label={strings.view.newNote}
					title={strings.view.newNote}
				>
					<Icon name="plus" size={17} strokeWidth={2.2} />
					<span>{strings.view.newNote}</span>
				</button>
			</div>
		</header>
	);
};
