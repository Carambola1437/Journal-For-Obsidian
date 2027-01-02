export interface JournalPluginSettings {
	folderPath: string; // Kept for backward compatibility
	defaultFolderPath: string | null; // Default folder path (dropdown selection)
	imageLimit: number;
	folderJournalViews: Record<string, string>; // folder path -> view file path
	folderDateFields: Record<string, string>; // folder path -> date field name (in frontmatter)
	/** Template folder path for selecting template files (e.g. "Templates") */
	templateFolderPath: string | null;
	/** Template file path for new notes (e.g. "Templates/Journal.md"), empty uses default format */
	templatePath: string | null;
	imageGap: number; // Gap between image containers (px)
	openInNewTab: boolean; // Open notes in new tab (true=new tab, false=current tab)
	enableEditorImageLayout: boolean; // Enable journal-style image layout in Live Preview for default folder
	/** Open journal entries in the dedicated photo-top / text-below editor */
	useJournalEditor: boolean;
	showJournalStats: boolean; // Show stats bar (consecutive days, word count, days with entries)
	/** On this day section display mode (optional, defaults to 'single') */
	onThisDayDisplayMode?: 'single' | 'all' | 'hidden';
	/** Map & worldwide place search provider */
	mapProvider?: 'osm' | 'mapbox' | 'amap';
	/** Mapbox access token (kept in memory; encrypted in data.json under `secrets`) */
	mapboxApiKey?: string;
	/** Amap Web Service API key (kept in memory; encrypted in data.json under `secrets`) */
	amapApiKey?: string;
	/** Vault-relative folder for photos imported from the album; empty = vault root */
	imageFolderPath: string;
	/** Interface style: 'lucian' (refactored look) or 'classic' (original Apple Journal design) */
	uiStyle?: 'classic' | 'lucian';
	/**
	 * Journal groups: custom-named folders directly inside the default folder
	 * (`<default folder>/<group>/<notes>`). First use creates 「手记」.
	 */
	journalGroups?: string[];
	/** Name of the group the journal view currently shows. */
	activeGroup?: string | null;
}

export const DEFAULT_SETTINGS: JournalPluginSettings = {
	folderPath: '',
	defaultFolderPath: null,
	imageLimit: 5,
	folderJournalViews: {},
	folderDateFields: {},
	templateFolderPath: null,
	templatePath: null,
	imageGap: 4,
	openInNewTab: true,
	enableEditorImageLayout: false,
	useJournalEditor: true,
	showJournalStats: false,
	mapProvider: 'osm',
	mapboxApiKey: '',
	amapApiKey: '',
	imageFolderPath: '',
	uiStyle: 'lucian',
	journalGroups: [],
	activeGroup: null,
};
