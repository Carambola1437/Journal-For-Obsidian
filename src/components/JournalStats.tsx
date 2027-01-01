import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useJournalData } from '../context/JournalDataContext';
import { useJournalView } from '../context/JournalViewContext';
import { StatisticsCalculator } from '../utils/StatisticsCalculator';
import { resolveUiStyle } from '../utils/uiStyle';
import { strings } from '../i18n';
import { Icon, type IconName } from './ui/Icon';

const formatNumber = (num: number): string => {
	if (num >= 10000) {
		const w = Math.floor(num / 10000);
		const remainder = Math.floor((num % 10000) / 1000);
		return remainder > 0 ? `${w}.${remainder}w` : `${w}w`;
	}
	if (num >= 1000) {
		const k = Math.floor(num / 1000);
		const remainder = Math.floor((num % 1000) / 100);
		return remainder > 0 ? `${k}.${remainder}k` : `${k}k`;
	}
	return num.toString();
};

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

interface StatDef {
	icon: IconName;
	tone: string;
	label: string;
	value: number;
}

const StatCell: React.FC<{ stat: StatDef; animate: boolean }> = ({ stat, animate }) => {
	const counted = useCountUp(animate ? stat.value : 0);
	const value = animate ? counted : stat.value;
	return (
		<div
			className="journal-stat-item"
			role="group"
			aria-label={`${stat.label}: ${formatNumber(stat.value)}`}
		>
			<div className={`journal-stat-icon journal-stat-icon-${stat.tone}`}>
				<Icon name={stat.icon} size={13} />
			</div>
			<div className="journal-stat-text" aria-hidden="true">
				<div className="journal-stat-value">{formatNumber(Math.round(value))}</div>
				<div className="journal-stat-label">{stat.label}</div>
			</div>
		</div>
	);
};

export const JournalStats: React.FC = memo(() => {
	const { entries } = useJournalData();
	const { plugin } = useJournalView();
	const animate = resolveUiStyle(plugin?.settings) === 'lucian';

	const stats = useMemo<StatDef[]>(() => [
		{
			icon: 'flame',
			tone: 'flame',
			label: strings.stats.consecutiveDays,
			value: StatisticsCalculator.calculateConsecutiveDays(entries),
		},
		{
			icon: 'words',
			tone: 'words',
			label: strings.stats.totalWords,
			value: StatisticsCalculator.calculateTotalWords(entries),
		},
		{
			icon: 'calendar',
			tone: 'calendar',
			label: strings.stats.totalDays,
			value: StatisticsCalculator.calculateTotalDays(entries),
		},
	], [entries]);

	return (
		<div className="journal-stats">
			{stats.map((stat) => (
				<StatCell key={stat.tone} stat={stat} animate={animate} />
			))}
		</div>
	);
});

JournalStats.displayName = 'JournalStats';
