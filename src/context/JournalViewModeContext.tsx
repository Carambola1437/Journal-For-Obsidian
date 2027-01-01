import React, { createContext, useContext, useState, ReactNode } from 'react';

export type JournalViewMode = 'list' | 'map' | 'analysis';

interface JournalViewModeContextValue {
	viewMode: JournalViewMode;
	setViewMode: (mode: JournalViewMode) => void;
}

const JournalViewModeContext = createContext<JournalViewModeContextValue | null>(null);

export const useJournalViewMode = () => {
	const context = useContext(JournalViewModeContext);
	if (!context) {
		throw new Error('useJournalViewMode must be used within JournalViewModeProvider');
	}
	return context;
};

export const JournalViewModeProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
	const [viewMode, setViewMode] = useState<JournalViewMode>('list');
	return (
		<JournalViewModeContext.Provider value={{ viewMode, setViewMode }}>
			{children}
		</JournalViewModeContext.Provider>
	);
};
