import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useJournalData } from '../context/JournalDataContext';
import { useJournalView } from '../context/JournalViewContext';
import { useJournalViewMode } from '../context/JournalViewModeContext';
import { StatisticsCalculator } from '../utils/StatisticsCalculator';
import { resolveUiStyle } from '../utils/uiStyle';
import { strings } from '../i18n';
import { Icon } from './ui/Icon';

/**
 * Lucian 426 — numbers roll up like an odometer when they first appear and
 * ease from the previous value whenever the underlying count changes.
 */
function useCountUp(target: number, duration = 900): number {
	const [value, setValue] = useState(0);
	const previousRef = useRef(0);

	useEffect(() => {
		const from = previousRef.current;
		previousRef.current = target;
		const reduceMotion = typeof window !== 'undefined'
			&& typeof window.matchMedia === 'function'
			&& window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (reduceMotion || from === target || typeof requestAnimationFrame !== 'function') {
			setValue(target);
			return;
		}
		let frame = 0;
		const start = performance.now();
		const tick = (now: number) => {
			const progress = Math.min(1, (now - start) / duration);
			const eased = 1 - Math.pow(1 - progress, 4);
			setValue(from + (target - from) * eased);
			if (progress < 1) frame = requestAnimationFrame(tick);
		};
		frame = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(frame);
	}, [target, duration]);

	return value;
}

/**
 * Home "Analysis" card — a single button that opens the analysis view.
 * Every number is shown as an exact integer (no k / w abbreviation).
 */
export const JournalStats: React.FC = memo(() => {
	const { entries } = useJournalData();
	const { setViewMode } = useJournalViewMode();
	const { plugin } = useJournalView();
	const animate = resolveUiStyle(plugin?.settings) === 'lucian';

	const stats = useMemo(() => ({
		totalWords: StatisticsCalculator.calculateTotalWords(entries),
		entriesThisYear: StatisticsCalculator.calculateEntriesThisYear(entries),
		totalDays: StatisticsCalculator.calculateTotalDays(entries),
	}), [entries]);

	// Lucian keeps the rolling odometer on the big total; classic shows it at once.
	const countedTotal = useCountUp(animate ? stats.totalWords : 0);
	const totalDisplay = animate ? Math.round(countedTotal) : stats.totalWords;

	return (
		<button
			type="button"
			className="journal-analysis-card"
			aria-label={strings.stats.viewDetails}
			title={strings.stats.viewDetails}
			onClick={() => setViewMode('analysis')}
		>
			<span className="journal-analysis-card-head">{strings.stats.analysis}</span>
			<span className="journal-analysis-card-body">
				<span className="journal-analysis-primary">
					<span className="journal-analysis-total">{totalDisplay}</span>
					<span className="journal-analysis-total-label">{strings.stats.totalWordsExact}</span>
				</span>
				<span className="journal-analysis-sides">
					<span className="journal-analysis-side">
						<span className="journal-analysis-side-top">
							<Icon name="book" size={15} />
							<span className="journal-analysis-side-value">{stats.entriesThisYear}</span>
						</span>
						<span className="journal-analysis-side-label">{strings.stats.entriesThisYear}</span>
					</span>
					<span className="journal-analysis-side">
						<span className="journal-analysis-side-top">
							<Icon name="calendar" size={15} />
							<span className="journal-analysis-side-value">{stats.totalDays}</span>
						</span>
						<span className="journal-analysis-side-label">{strings.stats.totalDaysShort}</span>
					</span>
				</span>
			</span>
		</button>
	);
});

JournalStats.displayName = 'JournalStats';
