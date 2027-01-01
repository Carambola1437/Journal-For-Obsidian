import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useJournalView } from '../context/JournalViewContext';
import { useJournalData } from '../context/JournalDataContext';
import { useJournalViewMode, type JournalViewMode } from '../context/JournalViewModeContext';
import { strings } from '../i18n';
import { createNewEntry } from '../utils/createEntry';
import { resolveUiStyle } from '../utils/uiStyle';
import { Icon } from './ui/Icon';

const MODES: Array<{
	mode: JournalViewMode;
	icon: 'timeline' | 'map';
	classicIcon: 'list' | 'map';
	label: string;
}> = [
	{ mode: 'list', icon: 'timeline', classicIcon: 'list', label: strings.view.listMode },
	{ mode: 'map', icon: 'map', classicIcon: 'map', label: strings.view.mapMode },
];

interface KnobPosition {
	left: number;
	right: number;
}

export const JournalHeader: React.FC = () => {
	const { app, plugin, targetFolderPath } = useJournalView();
	const { refresh } = useJournalData();
	const { viewMode, setViewMode } = useJournalViewMode();
	const lucian = resolveUiStyle(plugin?.settings) === 'lucian';

	// Lucian 047 — sliding segmented control. The active pill is a single knob
	// that stretches toward the newly chosen option with a spring.
	const segRef = useRef<HTMLDivElement>(null);
	const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
	const [knob, setKnob] = useState<KnobPosition>({ left: 3, right: 3 });
	const [direction, setDirection] = useState<'go-l' | 'go-r' | ''>('');
	// The analysis view lives outside the tab set, so no tab is active there.
	const activeIndex = MODES.findIndex((item) => item.mode === viewMode);

	const measure = useCallback(() => {
		if (activeIndex < 0) return;
		const seg = segRef.current;
		const item = itemRefs.current[activeIndex];
		if (!seg || !item) return;
		const left = item.offsetLeft;
		const right = seg.clientWidth - item.offsetLeft - item.offsetWidth;
		setKnob({ left, right: Math.max(0, right) });
	}, [activeIndex]);

	useLayoutEffect(() => {
		measure();
	}, [measure]);

	useEffect(() => {
		const seg = segRef.current;
		if (!seg) return;
		const observer = new ResizeObserver(() => measure());
		observer.observe(seg);
		window.addEventListener('resize', measure);
		return () => {
			observer.disconnect();
			window.removeEventListener('resize', measure);
		};
	}, [measure]);

	const selectMode = (index: number, focus = false) => {
		const next = MODES[index];
		if (!next) return;
		setDirection(index > activeIndex ? 'go-r' : index < activeIndex ? 'go-l' : '');
		setViewMode(next.mode);
		if (focus) itemRefs.current[index]?.focus();
	};

	const handleTabKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
		if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
		event.preventDefault();
		const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1;
		// From the analysis view (no active tab) jump to the first/last tab.
		const nextIndex = activeIndex < 0
			? (step > 0 ? 0 : MODES.length - 1)
			: (activeIndex + step + MODES.length) % MODES.length;
		selectMode(nextIndex, true);
	};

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
				<div
					ref={segRef}
					className={`journal-segmented ${direction}`}
					role="tablist"
					aria-label={strings.view.title}
					onKeyDown={handleTabKeyDown}
				>
					{activeIndex >= 0 && (
						<span
							className="journal-seg-knob"
							aria-hidden="true"
							style={{ ['--l' as string]: `${knob.left}px`, ['--r' as string]: `${knob.right}px` }}
						/>
					)}
					{MODES.map(({ mode, icon, classicIcon, label }, index) => (
						<button
							key={mode}
							ref={(element) => {
								itemRefs.current[index] = element;
							}}
							type="button"
							role="tab"
							aria-selected={viewMode === mode}
							tabIndex={viewMode === mode || (activeIndex < 0 && index === 0) ? 0 : -1}
							className={`journal-segmented-item ${viewMode === mode ? 'is-active' : ''}`}
							onClick={() => selectMode(index)}
							title={label}
							aria-label={label}
						>
							<Icon name={lucian ? icon : classicIcon} size={16} />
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
					{lucian
						? <Icon name="book-plus" size={18} strokeWidth={2} />
						: <Icon name="plus" size={17} strokeWidth={2.2} />}
				</button>
			</div>
		</header>
	);
};
