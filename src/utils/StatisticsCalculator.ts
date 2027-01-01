import { JournalEntry } from './utils';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Local-midnight timestamp for an entry date (used to compare calendar days). */
function startOfLocalDay(date: Date): number {
	const d = new Date(date);
	d.setHours(0, 0, 0, 0);
	return d.getTime();
}

/**
 * Whole calendar days between two local-midnight timestamps.
 * Rounded so a 23h/25h DST day still counts as one day.
 */
function calendarDayDiff(from: number, to: number): number {
	return Math.round((to - from) / DAY_MS);
}

/**
 * Statistics calculator
 * Computes journal-related stats
 */
export class StatisticsCalculator {
	/**
	 * Calculate consecutive days with entries
	 * From today backward
	 */
	static calculateConsecutiveDays(entries: JournalEntry[]): number {
		if (entries.length === 0) return 0;

		// Get all unique dates
		const dates = new Set(
			entries.map((e) => {
				const d = new Date(e.date);
				d.setHours(0, 0, 0, 0);
				return d.getTime();
			})
		);

		const sortedDates = Array.from(dates).sort((a, b) => b - a);
		if (sortedDates.length === 0) return 0;

		// Count consecutive from today
		const today = new Date();
		today.setHours(0, 0, 0, 0);
		const todayTime = today.getTime();

		let consecutive = 0;
		let currentDate = todayTime;

		for (const dateTime of sortedDates) {
			if (dateTime === currentDate) {
				consecutive++;
				currentDate -= 24 * 60 * 60 * 1000; // Subtract one day
			} else if (dateTime < currentDate) {
				break;
			}
		}

		return consecutive;
	}

	/**
	 * Calculate total word count
	 */
	static calculateTotalWords(entries: JournalEntry[]): number {
		return entries.reduce((sum, e) => sum + e.wordCount, 0);
	}

	/**
	 * Calculate days with entries (unique dates)
	 */
	static calculateTotalDays(entries: JournalEntry[]): number {
		if (entries.length === 0) return 0;

		const uniqueDates = new Set(
			entries.map((e) => {
				const d = new Date(e.date);
				d.setHours(0, 0, 0, 0);
				return d.getTime();
			})
		);

		return uniqueDates.size;
	}

	/**
	 * Calculate total image count
	 */
	static calculateTotalImages(entries: JournalEntry[]): number {
		return entries.reduce((sum, e) => sum + e.images.length, 0);
	}

	/**
	 * Count entries written in the given local calendar year
	 */
	static calculateEntriesThisYear(entries: JournalEntry[], year: number = new Date().getFullYear()): number {
		return entries.reduce((count, e) => {
			const d = new Date(e.date);
			return d.getFullYear() === year ? count + 1 : count;
		}, 0);
	}

	/**
	 * Sum the word count of entries written in the given local calendar year
	 */
	static calculateWordsThisYear(entries: JournalEntry[], year: number = new Date().getFullYear()): number {
		return entries.reduce((sum, e) => {
			const d = new Date(e.date);
			return d.getFullYear() === year ? sum + e.wordCount : sum;
		}, 0);
	}

	/**
	 * Longest run of consecutive calendar days that have at least one entry.
	 * Duplicate dates count once; day gaps are rounded to stay DST-safe.
	 */
	static calculateLongestStreak(entries: JournalEntry[]): number {
		if (entries.length === 0) return 0;

		const uniqueDays = Array.from(new Set(entries.map((e) => startOfLocalDay(e.date)))).sort((a, b) => a - b);
		if (uniqueDays.length === 0) return 0;

		let longest = 1;
		let current = 1;
		for (let i = 1; i < uniqueDays.length; i++) {
			if (calendarDayDiff(uniqueDays[i - 1], uniqueDays[i]) === 1) {
				current++;
				if (current > longest) longest = current;
			} else {
				current = 1;
			}
		}
		return longest;
	}

	/**
	 * Average words per entry (rounded); 0 when there are no entries
	 */
	static calculateAverageWords(entries: JournalEntry[]): number {
		if (entries.length === 0) return 0;
		return Math.round(StatisticsCalculator.calculateTotalWords(entries) / entries.length);
	}
}
