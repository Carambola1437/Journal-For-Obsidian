import React from 'react';
import { App } from 'obsidian';
import { strings } from '../../i18n';
import { DateCalendarPicker } from '../DateCalendarPicker';
import { WeatherPicker } from '../WeatherPicker';
import { Icon } from '../ui/Icon';
import { LocationMapModal } from '../../utils/LocationMapModal';
import type { MapConfig } from '../../utils/geocoding';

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
	/** GPS locations read from photos in this entry (EXIF). */
	photoLocations?: Array<{ name: string; lat: number; lon: number; url?: string }>;
	onTitleChange: (value: string) => void;
	onDateChange: (value: string) => void;
	onWeatherChange: (value: string) => void;
	onLocationNameChange: (value: string) => void;
	onLocationBlur: () => void;
	onLocationPick: (value: string, name?: string) => void;
}

/** Title + date / weather / place row for the entry editor. */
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
}) => (
	<div className="aj-entry-fields">
		<input
			className="aj-entry-title"
			value={title}
			placeholder={strings.entryEditor.title}
			aria-label={strings.entryEditor.title}
			onChange={(event) => onTitleChange(event.target.value)}
		/>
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
);
