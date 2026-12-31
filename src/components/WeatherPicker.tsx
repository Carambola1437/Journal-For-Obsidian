import React, { useCallback, useRef, useState } from 'react';
import { strings } from '../i18n';
import { useClickOutside } from '../hooks/useClickOutside';
import { Icon } from './ui/Icon';

interface WeatherPickerProps {
	value: string;
	onChange: (value: string) => void;
}

/** Weather text input with an icon/condition picker; free typing is preserved. */
export const WeatherPicker: React.FC<WeatherPickerProps> = ({ value, onChange }) => {
	const [open, setOpen] = useState(false);
	const rootRef = useRef<HTMLDivElement>(null);
	const close = useCallback(() => setOpen(false), []);
	useClickOutside(rootRef, open, close);

	return (
		<div className="aj-field-control" ref={rootRef}>
			<input
				type="text"
				value={value}
				placeholder={strings.entry.weather}
				aria-label={strings.entry.weather}
				onChange={(event) => onChange(event.target.value)}
			/>
			<button
				type="button"
				className="aj-field-action"
				title={strings.entryEditor.pickWeather}
				aria-label={strings.entryEditor.pickWeather}
				aria-expanded={open}
				onClick={() => setOpen((previous) => !previous)}
			>
				<Icon name="sun" size={16} />
			</button>
			{open && (
				<div className="aj-weather-popover" role="dialog" aria-label={strings.entryEditor.pickWeather}>
					{strings.entryEditor.weatherOptions.map((option) => (
						<button
							type="button"
							key={option}
							className={value === option ? 'is-selected' : ''}
							aria-pressed={value === option}
							onClick={() => {
								onChange(option);
								setOpen(false);
							}}
						>
							{option}
						</button>
					))}
				</div>
			)}
		</div>
	);
};
