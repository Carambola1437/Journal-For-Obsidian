import React, { useEffect, useRef, useState } from 'react';
import { App } from 'obsidian';
import { strings } from '../../i18n';
import { DateCalendarPicker } from '../DateCalendarPicker';
import { WeatherPicker } from '../WeatherPicker';
import { Icon } from '../ui/Icon';
import { LocationMapModal } from '../../utils/LocationMapModal';
import type { MapConfig } from '../../utils/geocoding';
import type { PhotoLocationOption } from '../../utils/photoMetadata';

interface EntryMetaFieldsProps {
	app: App;
	mapConfig: MapConfig;
	title: string;
	date: string;
	weather: string;
	/** Stored location value (coordinates or legacy text), used to seed the map. */
	location: string;
	locationName: string;
	resolvingLocation: boolean;
	/** Capture dates read from photos in this entry (EXIF). */
	photoTimes?: Array<{ name: string; date: string; time?: string; url?: string }>;
	/**
	 * Locations read from photos in this entry (EXIF): GPS coordinates when the
	 * photo has them, otherwise the place name from ImageDescription.
	 */
	photoLocations?: PhotoLocationOption[];
	onTitleChange: (value: string) => void;
	onDateChange: (value: string) => void;
	onWeatherChange: (value: string) => void;
	onLocationNameChange: (value: string) => void;
	onLocationBlur: () => void;
	onLocationPick: (value: string, name?: string) => void;
}

/**
 * Title + a compact three-dot button on the same row. Clicking the dots
 * opens a floating panel with the date / weather / place fields; the panel
 * overlays the content below instead of pushing it down.
 */
export const EntryMetaFields: React.FC<EntryMetaFieldsProps> = ({
	app,
	mapConfig,
	title,
	date,
	weather,
	location,
	locationName,
	resolvingLocation,
	photoTimes = [],
	photoLocations = [],
	onTitleChange,
	onDateChange,
	onWeatherChange,
	onLocationNameChange,
	onLocationBlur,
	onLocationPick,
}) => {
	const [metaOpen, setMetaOpen] = useState(false);
	const fieldsRef = useRef<HTMLDivElement>(null);
	const triggerRef = useRef<HTMLButtonElement>(null);

	// Close the panel on outside click or Escape. Escape inside the inner date /
	// weather pickers closes only that picker, not the whole panel.
	useEffect(() => {
		if (!metaOpen) return;
		const onPointerDown = (event: MouseEvent | TouchEvent) => {
			const target = event.target as Node | null;
			if (fieldsRef.current && target && !fieldsRef.current.contains(target)) {
				setMetaOpen(false);
			}
		};
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key !== 'Escape') return;
			// Let an open date / weather picker consume the first Escape.
			if (fieldsRef.current?.querySelector('.aj-calendar-popover, .aj-weather-popover')) return;
			setMetaOpen(false);
			triggerRef.current?.focus();
		};
		document.addEventListener('mousedown', onPointerDown);
		document.addEventListener('touchstart', onPointerDown);
		document.addEventListener('keydown', onKeyDown);
		return () => {
			document.removeEventListener('mousedown', onPointerDown);
			document.removeEventListener('touchstart', onPointerDown);
			document.removeEventListener('keydown', onKeyDown);
		};
	}, [metaOpen]);

	const closeMeta = () => {
		setMetaOpen(false);
		triggerRef.current?.focus();
	};

	return (
		<div className="aj-entry-fields" ref={fieldsRef}>
			<input
				className="aj-entry-title"
				value={title}
				placeholder={strings.entryEditor.title}
				aria-label={strings.entryEditor.title}
				onChange={(event) => onTitleChange(event.target.value)}
			/>
			<button
				ref={triggerRef}
				type="button"
				className={`aj-meta-trigger${metaOpen ? ' is-open' : ''}`}
				onClick={() => setMetaOpen((open) => !open)}
				aria-haspopup="dialog"
				aria-expanded={metaOpen}
				title={strings.entryEditor.metaEditor}
				aria-label={strings.entryEditor.metaEditor}
			>
				<Icon name="menu" size={18} />
			</button>
			{metaOpen && (
				<div className="aj-meta-popover" role="dialog" aria-label={strings.entryEditor.metaEditor}>
					<div className="aj-meta-popover-head">
						<span className="aj-meta-popover-title">{strings.entryEditor.metaEditor}</span>
						<button
							type="button"
							className="aj-meta-popover-close"
							onClick={closeMeta}
							aria-label={strings.common.close}
							title={strings.common.close}
						>
							<Icon name="x" size={15} />
						</button>
					</div>
					<div className="aj-entry-field-row">
						<label className="aj-meta-field">
							<span><Icon name="calendar" size={12} />{strings.entryEditor.date}</span>
							<DateCalendarPicker value={date} onChange={onDateChange} photoTimes={photoTimes} />
						</label>
						<label className="aj-meta-field">
							<span><Icon name="sun" size={12} />{strings.entry.weather}</span>
							<WeatherPicker value={weather} onChange={onWeatherChange} />
						</label>
						<label className="aj-meta-field aj-meta-field-location">
							<span><Icon name="pin" size={12} />{strings.entry.location}</span>
							<div className="aj-field-control">
								<input
									type="text"
									value={locationName}
									placeholder={resolvingLocation ? strings.entryEditor.resolveLocation : '—'}
									aria-label={strings.entry.location}
									onChange={(event) => onLocationNameChange(event.target.value)}
									onBlur={onLocationBlur}
									onKeyDown={(event) => {
										if (event.key === 'Enter') (event.target as HTMLInputElement).blur();
									}}
								/>
								<button
									type="button"
									className="aj-field-action"
									title={strings.entryEditor.pickLocation}
									aria-label={strings.entryEditor.pickLocation}
									onClick={() => new LocationMapModal(app, mapConfig, location, onLocationPick, photoLocations).open()}
								>
									<Icon name="map" size={16} />
								</button>
							</div>
						</label>
					</div>
				</div>
			)}
		</div>
	);
};
