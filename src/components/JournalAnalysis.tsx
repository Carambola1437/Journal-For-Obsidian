import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { useJournalData } from '../context/JournalDataContext';
import { useJournalViewMode } from '../context/JournalViewModeContext';
import { StatisticsCalculator } from '../utils/StatisticsCalculator';
import { strings } from '../i18n';
import { Icon, type IconName } from './ui/Icon';
import { JournalCalendar } from './JournalCalendar';
import { OnThisDaySection } from './OnThisDaySection';
import { JournalList } from './JournalList';

interface AnalysisTile {
	icon: IconName;
	label: string;
	value: number;
}

/**
 * Analysis view — detailed statistics tiles, the month calendar (moved out of
 * the header tabs), "On this day" and the journal list.
 */
export const JournalAnalysis: React.FC = () => {
	const { entries } = useJournalData();
	const { setViewMode } = useJournalViewMode();
	const rootRef = useRef<HTMLDivElement>(null);

	const scrollToTop = useCallback(() => {
		try {
			const container = rootRef.current?.closest('.journal-view-container') as HTMLElement | null;
			if (container && typeof container.scrollTo === 'function') {
				container.scrollTo({ top: 0 });
			}
		} catch {
			// Scrolling is a progressive enhancement — never let it break navigation.
		}
	}, []);

	// Entering the analysis view starts at the top (the home list may be scrolled).
	useEffect(() => {
		scrollToTop();
	}, [scrollToTop]);

	const back = useCallback(() => {
		setViewMode('list');
		scrollToTop();
	}, [setViewMode, scrollToTop]);

	const tiles = useMemo<AnalysisTile[]>(() => [
		{
			icon: 'words',
			label: strings.stats.totalWords,
			value: StatisticsCalculator.calculateTotalWords(entries),
		},
		{
			icon: 'words',
			label: strings.stats.yearWords,
			value: StatisticsCalculator.calculateWordsThisYear(entries),
		},
		{
			icon: 'book',
			label: strings.stats.entriesThisYear,
			value: StatisticsCalculator.calculateEntriesThisYear(entries),
		},
		{
			icon: 'calendar',
			label: strings.stats.totalDaysShort,
			value: StatisticsCalculator.calculateTotalDays(entries),
		},
		{
			icon: 'flame',
			label: strings.stats.consecutiveDays,
			value: StatisticsCalculator.calculateConsecutiveDays(entries),
		},
		{
			icon: 'flame',
			label: strings.stats.longestStreak,
			value: StatisticsCalculator.calculateLongestStreak(entries),
		},
		{
			icon: 'image',
			label: strings.stats.photos,
			value: StatisticsCalculator.calculateTotalImages(entries),
		},
		{
			icon: 'words',
			label: strings.stats.averageWords,
			value: StatisticsCalculator.calculateAverageWords(entries),
		},
	], [entries]);

	return (
		<div className="journal-analysis-view" ref={rootRef}>
			<div className="journal-analysis-topbar">
				<button
					type="button"
					className="journal-analysis-back"
					aria-label={strings.stats.back}
					title={strings.stats.back}
					onClick={back}
				>
					<Icon name="chevron-left" size={18} />
				</button>
				<h2 className="journal-analysis-heading">{strings.stats.analysis}</h2>
			</div>

			<section className="journal-analysis-details" aria-label={strings.stats.detailsTitle}>
				<h3 className="journal-analysis-section-title">{strings.stats.detailsTitle}</h3>
				<div className="journal-analysis-grid">
					{tiles.map((tile) => (
						<div
							key={tile.label}
							className="journal-analysis-tile"
							role="group"
							aria-label={`${tile.label}: ${tile.value}`}
						>
							<span className="journal-analysis-tile-icon">
								<Icon name={tile.icon} size={14} />
							</span>
							<span className="journal-analysis-tile-text">
								<span className="journal-analysis-tile-value">{tile.value}</span>
								<span className="journal-analysis-tile-label">{tile.label}</span>
							</span>
						</div>
					))}
				</div>
			</section>

			<div className="journal-calendar-with-list">
				<section className="journal-analysis-calendar" aria-label={strings.stats.calendar}>
					<h3 className="journal-analysis-section-title">{strings.stats.calendar}</h3>
					<JournalCalendar />
				</section>
				<OnThisDaySection />
				<JournalList />
			</div>
		</div>
	);
};

JournalAnalysis.displayName = 'JournalAnalysis';
