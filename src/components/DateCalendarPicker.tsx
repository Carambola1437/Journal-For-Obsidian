import React, { useCallback, useMemo, useRef, useState } from 'react';
import { strings } from '../i18n';
import { dateToIso, getMonthGrid } from '../utils/calendarUtils';
import { parseDate } from '../utils/utils';
import { useClickOutside } from '../hooks/useClickOutside';
import { Icon } from './ui/Icon';

interface DateCalendarPickerProps {
	value: string;
	onChange: (value: string) => void;
	/** Capture dates read from the entry's photos (EXIF). Optional shortcuts, never auto-applied. */
	photoTimes?: Array<{ name: string; date: string; time?: string; url?: string }>;
}

/** A free-text date field with a compact, keyboard-dismissible month picker. */
export const DateCalendarPicker: React.FC<DateCalendarPickerProps> = ({ value, onChange, photoTimes = [] }) => {
	const [open, setOpen] = useState(false);
	const [cursor, setCursor] = useState<Date>(() => parseDate(value) ?? new Date());
	const rootRef = useRef<HTMLDivElement>(null);
	const close = useCallback(() => setOpen(false), []);
	useClickOutside(rootRef, open, close);

	const selected = parseDate(value);
	const selectedIso = selected ? dateToIso(selected) : '';
	const days = useMemo(() => getMonthGrid(cursor), [cursor]);
	const month = cursor.getMonth();
	const year = cursor.getFullYear();

	return (
		<div className="aj-field-control" ref={rootRef}>
			<input
				type="text"
				value={value}
				placeholder="YYYY-MM-DD"
				aria-label={strings.entryEditor.date}
				onChange={(event) => onChange(event.target.value)}
			/>
			<button
				type="button"
				className="aj-field-action"
				title={strings.entryEditor.pickDate}
				aria-label={strings.entryEditor.pickDate}
				aria-expanded={open}
				onClick={() => {
					setCursor(parseDate(value) ?? new Date());
					setOpen((previous) => !previous);
				}}
			>
				<Icon name="calendar" size={16} />
			</button>
			{open && (
				<div className="aj-calendar-popover" role="dialog" aria-label={strings.entryEditor.pickDate}>
					<div className="aj-calendar-popover-header">
						<button type="button" title={strings.calendar.prevMonth} onClick={() => setCursor(new Date(year, month - 1, 1))}>
							<Icon name="chevron-left" size={17} />
						</button>
						<span>{strings.formatMonthGroupKey(year, month)}</span>
						<button type="button" title={strings.calendar.nextMonth} onClick={() => setCursor(new Date(year, month + 1, 1))}>
							<Icon name="chevron-right" size={17} />
						</button>
					</div>
					<div className="aj-calendar-popover-weekdays">
						{strings.calendar.weekdayShort.map((label, index) => <span key={index}>{label}</span>)}
					</div>
					<div className="aj-calendar-popover-days">
						{days.map((day) => (
							<button
								type="button"
								key={day.iso}
								className={`${day.type !== 'current' ? 'is-outside' : ''} ${day.isToday ? 'is-today' : ''} ${selectedIso === day.iso ? 'is-selected' : ''}`}
								aria-label={day.iso}
								aria-pressed={selectedIso === day.iso}
								onClick={() => {
									onChange(day.iso);
									setOpen(false);
								}}
							>
								{day.date.getDate()}
							</button>
						))}
					</div>
					<button
						type="button"
						className="aj-calendar-popover-today"
						onClick={() => {
							onChange(dateToIso(new Date()));
							setOpen(false);
						}}
					>
						{strings.calendar.goToToday}
					</button>
					{photoTimes.length > 0 && (
						<div className="aj-calendar-photo-times">
							<div className="aj-calendar-photo-times-title">{strings.entryEditor.photoTimesTitle}</div>
							{photoTimes.map((item, index) => (
								<button
									type="button"
									key={`${item.name}-${index}`}
									className="aj-photo-time-option"
									title={strings.entryEditor.usePhotoTime(item.name)}
									aria-label={`${strings.entryEditor.usePhotoTime(item.name)} · ${item.date}`}
									onClick={() => {
										onChange(item.date);
										setOpen(false);
									}}
								>
									<span className="aj-photo-time-thumb-wrap">
										{item.url
											? <img className="aj-photo-time-thumb" src={item.url} alt="" loading="lazy" draggable={false} />
											: <span className="aj-photo-time-thumb-placeholder"><Icon name="image" size={18} /></span>}
									</span>
									<span className="aj-photo-time-date">{item.date}</span>
								</button>
							))}
						</div>
					)}
				</div>
			)}
		</div>
	);
};
