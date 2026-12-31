import React, { memo, useMemo } from 'react';
import { useJournalData } from '../context/JournalDataContext';
import { StatisticsCalculator } from '../utils/StatisticsCalculator';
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

interface StatDef {
	icon: IconName;
	tone: string;
	label: string;
	value: number;
}

export const JournalStats: React.FC = memo(() => {
	const { entries } = useJournalData();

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
				<div className="journal-stat-item" key={stat.tone}>
					<div className={`journal-stat-icon journal-stat-icon-${stat.tone}`}>
						<Icon name={stat.icon} size={18} />
					</div>
					<div className="journal-stat-text">
						<div className="journal-stat-value">{formatNumber(stat.value)}</div>
						<div className="journal-stat-label">{stat.label}</div>
					</div>
				</div>
			))}
		</div>
	);
});

JournalStats.displayName = 'JournalStats';
