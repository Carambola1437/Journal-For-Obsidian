import React, { useEffect, useMemo, useRef, useState } from 'react';
import { App } from 'obsidian';
import { strings } from '../../i18n';
import { Icon } from '../ui/Icon';
import { imageLinkTarget } from '../../utils/noteFormat';
import { resolveImageUrl } from '../../utils/imageLinks';

interface EntryAudioListProps {
	app: App;
	sourcePath: string;
	/** Audio embed links (`![[recordings/...]]`), in display order. */
	audio: string[];
	onChange: (next: string[]) => void;
}

/** `m:ss` clock for recording rows (e.g. `0:07`). */
export function formatTime(seconds: number): string {
	const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
	const minutes = Math.floor(safe / 60);
	const rest = safe % 60;
	return `${minutes}:${rest < 10 ? '0' : ''}${rest}`;
}

/** Basename of an embed target (falls back to the raw link when malformed). */
function displayName(link: string): string {
	const target = imageLinkTarget(link);
	const clean = target.split(/[?#]/)[0];
	const name = clean.split('/').pop() ?? '';
	return name || target || link;
}

/**
 * Voice recordings attached to an entry. Each row plays its hidden `<audio>`
 * element through the round play button; only one row plays at a time and the
 * progress bar / clock follow `timeupdate`. Rows with an unresolvable file
 * keep their remove button but cannot be played.
 */
export const EntryAudioList: React.FC<EntryAudioListProps> = ({ app, sourcePath, audio, onChange }) => {
	const audioRefs = useRef<Array<HTMLAudioElement | null>>([]);
	const [activeIndex, setActiveIndex] = useState<number | null>(null);
	const [playing, setPlaying] = useState(false);
	const [currentTime, setCurrentTime] = useState(0);
	const [durations, setDurations] = useState<Array<number | undefined>>([]);
	const activeIndexRef = useRef<number | null>(null);
	activeIndexRef.current = activeIndex;

	const urls = useMemo(
		() => audio.map((link) => resolveImageUrl(app, link, sourcePath)),
		[app, sourcePath, audio]
	);

	const pauseElements = (except?: number) => {
		audioRefs.current.forEach((el, index) => {
			if (!el || index === except) return;
			try {
				el.pause();
			} catch {
				// Element already detached.
			}
		});
	};

	// Adding / removing a recording changes indices: stop playback and reset
	// the clocks so stale positions can never leak into another row.
	useEffect(() => {
		pauseElements();
		setActiveIndex(null);
		activeIndexRef.current = null;
		setPlaying(false);
		setCurrentTime(0);
		setDurations([]);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [audio]);

	// Stop playback when the editor unmounts.
	useEffect(() => () => {
		audioRefs.current.forEach((el) => {
			if (!el) return;
			try {
				el.pause();
			} catch {
				// Element already detached.
			}
		});
	}, []);

	if (audio.length === 0) return null;

	const togglePlay = (index: number) => {
		const el = audioRefs.current[index];
		if (!el || !urls[index]) return;
		if (activeIndexRef.current === index && playing) {
			try {
				el.pause();
			} catch {
				// Element already detached.
			}
			setPlaying(false);
			return;
		}
		pauseElements(index);
		if (activeIndexRef.current !== index) setCurrentTime(0);
		activeIndexRef.current = index;
		setActiveIndex(index);
		try {
			const result = el.play() as Promise<void> | undefined;
			if (result && typeof result.then === 'function') {
				result.then(() => {
					if (activeIndexRef.current === index) setPlaying(true);
				}).catch(() => {
					if (activeIndexRef.current === index) setPlaying(false);
				});
			} else {
				setPlaying(true);
			}
		} catch {
			setPlaying(false);
		}
	};

	const remove = (index: number) => {
		const el = audioRefs.current[index];
		if (el) {
			try {
				el.pause();
			} catch {
				// Element already detached.
			}
		}
		onChange(audio.filter((_, i) => i !== index));
	};

	const rememberDuration = (index: number, el: HTMLAudioElement) => {
		const raw = el.duration;
		const value = Number.isFinite(raw) && raw > 0 ? raw : undefined;
		setDurations((prev) => {
			if (prev[index] === value) return prev;
			const next = prev.slice();
			next[index] = value;
			return next;
		});
	};

	return (
		<div className="aj-audio-list" role="list" aria-label={strings.entryEditor.audioRecordings}>
			{audio.map((link, index) => {
				const url = urls[index] || '';
				const isActive = activeIndex === index;
				const isPlaying = isActive && playing;
				const duration = durations[index] || 0;
				const position = isActive ? currentTime : 0;
				const progress = duration > 0
					? Math.min(100, Math.max(0, (position / duration) * 100))
					: 0;
				const total = duration > 0 ? formatTime(duration) : '';
				const timeLabel = total ? `${formatTime(position)} / ${total}` : formatTime(position);
				const playLabel = isPlaying ? strings.entryEditor.pauseRecording : strings.entryEditor.playRecording;

				return (
					<div
						className={`aj-audio-item${isPlaying ? ' is-playing' : ''}`}
						role="listitem"
						key={`${link}-${index}`}
					>
						<button
							type="button"
							className="aj-audio-play"
							title={playLabel}
							aria-label={playLabel}
							onClick={() => togglePlay(index)}
							disabled={!url}
						>
							<Icon name={isPlaying ? 'pause' : 'play'} size={14} />
						</button>
						<div className="aj-audio-main">
							<div className="aj-audio-name">{displayName(link)}</div>
							<div className="aj-audio-progress" aria-hidden="true">
								<span className="aj-audio-progress-bar" style={{ width: `${progress}%` }} />
							</div>
						</div>
						<span className="aj-audio-time">{timeLabel}</span>
						<button
							type="button"
							className="aj-audio-remove"
							title={strings.entryEditor.removeRecording}
							aria-label={strings.entryEditor.removeRecording}
							onClick={() => remove(index)}
						>
							<Icon name="trash" size={14} />
						</button>
						<audio
							ref={(el) => {
								// Keep the last element even after React detaches the ref
								// (it passes null before passive cleanups run on unmount),
								// so the unmount cleanup below can still pause playback.
								if (el) audioRefs.current[index] = el;
							}}
							src={url || undefined}
							preload="metadata"
							onLoadedMetadata={(event) => rememberDuration(index, event.currentTarget)}
							onDurationChange={(event) => rememberDuration(index, event.currentTarget)}
							onPlay={() => {
								if (activeIndexRef.current === index) setPlaying(true);
							}}
							onPause={() => {
								if (activeIndexRef.current === index) setPlaying(false);
							}}
							onTimeUpdate={(event) => {
								if (activeIndexRef.current !== index) return;
								setCurrentTime(event.currentTarget.currentTime);
							}}
							onEnded={(event) => {
								const el = event.currentTarget;
								try {
									el.currentTime = 0;
								} catch {
									// Some media implementations reject seeks before metadata.
								}
								if (activeIndexRef.current === index) {
									setPlaying(false);
									setCurrentTime(0);
								}
							}}
						/>
					</div>
				);
			})}
		</div>
	);
};
