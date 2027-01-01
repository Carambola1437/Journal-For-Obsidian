import { App, Modal, Notice } from 'obsidian';
import { strings } from '../i18n';
import { iconSvgMarkup } from '../components/ui/Icon';
import {
	isRecordingSupported,
	pickRecordingMimeType,
	saveAudioRecording,
} from './audioRecording';

type RecorderState = 'idle' | 'requesting' | 'recording' | 'done' | 'error';
type RecorderError = 'unsupported' | 'failed' | null;

export interface AudioRecorderModalOptions {
	/** Vault-relative folder for the saved recording; empty = vault root. */
	folder: string;
	/** Called with the `![[...]]` embed link after a successful save. */
	onSaved: (link: string) => void;
}

/** `mm:ss` clock used by the recorder timer. */
function formatClock(ms: number): string {
	const totalSeconds = Math.max(0, Math.floor(ms / 1000));
	const minutes = Math.floor(totalSeconds / 60);
	const seconds = totalSeconds % 60;
	return `${minutes < 10 ? '0' : ''}${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
}

/**
 * Voice memo recorder dialog.
 *
 * State machine: idle → requesting → recording → done → (saved, closed).
 * Any failure lands in `error` with a hint; the environment check happens on
 * open so unsupported platforms show a disabled recorder button right away.
 * The DOM class names are a shared contract with the design preview.
 */
export class AudioRecorderModal extends Modal {
	private options: AudioRecorderModalOptions;
	private state: RecorderState = 'idle';
	private errorKind: RecorderError = null;
	private recorder: any = null;
	private stream: MediaStream | null = null;
	private chunks: Blob[] = [];
	private startedAt = 0;
	private elapsedMs = 0;
	private tickId: number | null = null;
	private stopping = false;
	private blob: Blob | null = null;
	private previewUrl: string | null = null;
	private previewEl: HTMLAudioElement | null = null;
	private saving = false;
	private saved = false;
	private closed = false;

	private stageEl!: HTMLDivElement;
	private buttonEl!: HTMLButtonElement;
	private buttonIconEl!: HTMLSpanElement;
	private timerEl!: HTMLDivElement;
	private hintEl!: HTMLDivElement;
	private retryEl!: HTMLButtonElement;
	private cancelEl!: HTMLButtonElement;
	private confirmEl!: HTMLButtonElement;

	constructor(app: App, options: AudioRecorderModalOptions) {
		super(app);
		this.options = options;
	}

	onOpen(): void {
		this.modalEl.addClass('aj-audio-recorder-modal');
		this.contentEl.addClass('aj-audio-recorder');
		this.setTitle('');
		this.closed = false;
		this.resetSession();
		this.buildUi();
		if (isRecordingSupported()) {
			this.render();
			this.buttonEl.focus();
		} else {
			this.fail('unsupported');
		}
	}

	onClose(): void {
		this.teardown();
		this.contentEl.empty();
	}

	// ------------------------------------------------------------------ DOM

	private buildUi(): void {
		this.contentEl.empty();

		const head = this.contentEl.createDiv({ cls: 'aj-audio-recorder-head' });
		head.createSpan({ cls: 'aj-audio-recorder-title', text: strings.entryEditor.recordAudio });
		const closeEl = head.createEl('button', {
			cls: 'aj-audio-recorder-close',
			attr: {
				type: 'button',
				title: strings.common.close,
				'aria-label': strings.common.close,
			},
		});
		closeEl.innerHTML = iconSvgMarkup('x', 16);
		closeEl.addEventListener('click', () => this.close());

		this.stageEl = this.contentEl.createDiv({ cls: 'aj-audio-recorder-stage' });
		this.buttonEl = this.stageEl.createEl('button', { cls: 'aj-audio-recorder-button' });
		this.buttonEl.type = 'button';
		this.buttonIconEl = this.buttonEl.createSpan({ cls: 'aj-audio-recorder-icon' });
		this.buttonEl.addEventListener('click', () => this.onMainButton());

		this.timerEl = this.stageEl.createDiv({ cls: 'aj-audio-recorder-timer' });
		this.timerEl.setAttribute('role', 'timer');
		this.timerEl.textContent = '00:00';

		this.hintEl = this.stageEl.createDiv({ cls: 'aj-audio-recorder-hint' });
		this.hintEl.setAttribute('role', 'status');
		this.hintEl.setAttribute('aria-live', 'polite');

		const actions = this.contentEl.createDiv({ cls: 'aj-audio-recorder-actions' });
		this.retryEl = actions.createEl('button', {
			cls: 'aj-audio-recorder-retry',
			attr: {
				type: 'button',
				title: strings.entryEditor.retakeRecording,
				'aria-label': strings.entryEditor.retakeRecording,
			},
		});
		this.retryEl.innerHTML = iconSvgMarkup('rotate-ccw', 18);
		this.retryEl.addEventListener('click', () => this.retry());

		this.cancelEl = actions.createEl('button', {
			cls: 'aj-audio-recorder-cancel',
			attr: {
				type: 'button',
				title: strings.common.cancel,
				'aria-label': strings.common.cancel,
			},
		});
		this.cancelEl.innerHTML = iconSvgMarkup('x', 18);
		this.cancelEl.addEventListener('click', () => this.close());

		this.confirmEl = actions.createEl('button', {
			cls: 'aj-audio-recorder-confirm',
			attr: {
				type: 'button',
				title: strings.entryEditor.recordAudio,
				'aria-label': strings.entryEditor.recordAudio,
			},
		});
		this.confirmEl.innerHTML = iconSvgMarkup('check', 18);
		this.confirmEl.addEventListener('click', () => void this.confirm());
	}

	/** Sync the DOM with the current state. */
	private render(): void {
		if (!this.stageEl) return;
		const state = this.state;
		this.stageEl.dataset.state = state;

		const unsupported = state === 'error' && this.errorKind === 'unsupported';
		const active = state === 'recording' || state === 'requesting';
		this.buttonIconEl.innerHTML = iconSvgMarkup(active ? 'stop' : 'mic', active ? 24 : 28);
		const buttonLabel = active ? strings.entryEditor.recording : strings.entryEditor.recordAudio;
		this.buttonEl.title = buttonLabel;
		this.buttonEl.setAttribute('aria-label', buttonLabel);
		// While the microphone prompt is open or a take is waiting for
		// confirmation, the big button is inert: the retry / confirm buttons
		// are the only actions in those states.
		this.buttonEl.disabled = unsupported || this.saving || state === 'requesting' || state === 'done';

		this.timerEl.textContent = formatClock(
			state === 'recording' ? this.liveElapsed() : state === 'done' ? this.elapsedMs : 0
		);
		this.hintEl.textContent = this.hintText();

		this.retryEl.disabled = !(
			state === 'done'
			|| (state === 'error' && this.errorKind !== 'unsupported')
		) || this.saving;
		this.cancelEl.disabled = this.saving;
		this.confirmEl.disabled = !(state === 'done' && !!this.blob && !this.saving && !this.saved);
	}

	private hintText(): string {
		switch (this.state) {
			case 'requesting':
				return strings.entryEditor.recordingRequesting;
			case 'recording':
				return strings.entryEditor.recording;
			case 'done':
				return strings.entryEditor.recordingDone;
			case 'error':
				return this.errorKind === 'unsupported'
					? strings.entryEditor.recordingUnsupported
					: strings.entryEditor.recordingFailed;
			default:
				return strings.entryEditor.recordingHint;
		}
	}

	// ------------------------------------------------------------ lifecycle

	private resetSession(): void {
		this.clearTick();
		this.recorder = null;
		this.stream = null;
		this.chunks = [];
		this.startedAt = 0;
		this.elapsedMs = 0;
		this.stopping = false;
		this.blob = null;
		this.previewUrl = null;
		this.previewEl = null;
		this.saving = false;
		this.saved = false;
		this.errorKind = null;
		this.state = 'idle';
	}

	private liveElapsed(): number {
		return this.startedAt > 0 ? Math.max(0, Date.now() - this.startedAt) : 0;
	}

	private clearTick(): void {
		if (this.tickId !== null) {
			window.clearInterval(this.tickId);
			this.tickId = null;
		}
	}

	private stopStream(stream: MediaStream | null): void {
		if (!stream || typeof stream.getTracks !== 'function') return;
		try {
			for (const track of stream.getTracks()) {
				try {
					track.stop();
				} catch {
					// Track already stopped.
				}
			}
		} catch {
			// Stream already released.
		}
	}

	private stopTracks(): void {
		if (this.stream) {
			this.stopStream(this.stream);
			this.stream = null;
		}
	}

	private discardPreview(): void {
		if (this.previewEl) {
			try {
				this.previewEl.pause();
			} catch {
				// Preview element already detached.
			}
			const parent = this.previewEl.parentNode;
			if (parent) parent.removeChild(this.previewEl);
			this.previewEl = null;
		}
		if (this.previewUrl) {
			try {
				URL.revokeObjectURL(this.previewUrl);
			} catch {
				// Object URL already revoked.
			}
			this.previewUrl = null;
		}
	}

	private discardRecording(): void {
		this.blob = null;
		this.elapsedMs = 0;
		this.discardPreview();
	}

	/** Stop the recorder, release the microphone and drop preview URLs. */
	private teardown(): void {
		this.closed = true;
		this.clearTick();
		const recorder = this.recorder;
		this.recorder = null;
		if (recorder) {
			recorder.ondataavailable = null;
			recorder.onstop = null;
			recorder.onerror = null;
			try {
				if (recorder.state !== 'inactive') recorder.stop();
			} catch {
				// Recorder already stopped.
			}
		}
		this.stopTracks();
		this.chunks = [];
		this.stopping = false;
		this.saving = false;
		this.blob = null;
		this.discardPreview();
	}

	private fail(kind: 'unsupported' | 'failed'): void {
		this.clearTick();
		this.stopTracks();
		this.recorder = null;
		this.stopping = false;
		this.errorKind = kind;
		this.discardRecording();
		if (!this.stageEl) return;
		this.state = 'error';
		this.render();
	}

	// ---------------------------------------------------------- state machine

	private onMainButton(): void {
		if (this.saving || this.closed) return;
		if (this.state === 'requesting') return;
		if (this.state === 'recording') {
			this.stopRecording();
			return;
		}
		void this.startRecording();
	}

	private async startRecording(): Promise<void> {
		if (this.saving || this.closed) return;
		if (!isRecordingSupported()) {
			this.fail('unsupported');
			return;
		}
		this.discardRecording();
		this.clearTick();
		this.startedAt = 0;
		this.stopping = false;
		this.errorKind = null;
		this.state = 'requesting';
		this.render();

		let stream: MediaStream;
		try {
			stream = await (navigator as any).mediaDevices.getUserMedia({ audio: true });
		} catch {
			if (this.closed) return;
			this.fail('failed');
			return;
		}
		// Cancelled or closed while the permission prompt was open.
		if (this.closed || this.state !== 'requesting') {
			this.stopStream(stream);
			return;
		}
		this.stream = stream;
		if (!this.startRecorder(stream)) {
			this.stopTracks();
			this.fail('failed');
			return;
		}
		this.startedAt = Date.now();
		this.state = 'recording';
		this.render();
		this.clearTick();
		this.tickId = window.setInterval(() => {
			if (this.closed || this.state !== 'recording') return;
			this.timerEl.textContent = formatClock(this.liveElapsed());
		}, 250);
	}

	private startRecorder(stream: MediaStream): boolean {
		const Recorder = (window as any).MediaRecorder;
		if (typeof Recorder !== 'function') return false;
		const preferred = pickRecordingMimeType();
		let recorder: any = null;
		try {
			recorder = preferred ? new Recorder(stream, { mimeType: preferred }) : new Recorder(stream);
		} catch {
			try {
				recorder = new Recorder(stream);
			} catch {
				return false;
			}
		}
		this.recorder = recorder;
		this.chunks = [];
		recorder.ondataavailable = (event: any) => {
			const data = event && event.data;
			if (data && (typeof data.size !== 'number' || data.size > 0)) this.chunks.push(data);
		};
		recorder.onerror = () => {
			if (this.closed) return;
			this.stopTracks();
			this.recorder = null;
			this.fail('failed');
		};
		recorder.onstop = () => this.finalizeRecording();
		try {
			recorder.start();
		} catch {
			this.recorder = null;
			return false;
		}
		return true;
	}

	private stopRecording(): void {
		if (this.state !== 'recording' || this.stopping) return;
		this.stopping = true;
		this.elapsedMs = this.liveElapsed();
		this.clearTick();
		this.timerEl.textContent = formatClock(this.elapsedMs);
		const recorder = this.recorder;
		if (!recorder) {
			this.fail('failed');
			return;
		}
		try {
			recorder.stop();
		} catch {
			this.recorder = null;
			this.fail('failed');
		}
	}

	private finalizeRecording(): void {
		const recorder = this.recorder;
		const chunks = this.chunks;
		this.chunks = [];
		this.recorder = null;
		this.stopping = false;
		this.clearTick();
		this.stopTracks();
		if (this.closed || this.state !== 'recording') return;

		const mimeType = (recorder && recorder.mimeType) || pickRecordingMimeType() || '';
		let blob: Blob;
		try {
			blob = new Blob(chunks, mimeType ? { type: mimeType } : undefined);
		} catch {
			this.fail('failed');
			return;
		}
		if (blob.size === 0) {
			// A take with no audio data must never be saved as a 0-byte file.
			this.fail('failed');
			return;
		}
		this.discardPreview();
		this.blob = blob;
		if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
			try {
				this.previewUrl = URL.createObjectURL(blob);
			} catch {
				this.previewUrl = null;
			}
		}
		this.previewEl = this.stageEl.createEl('audio', {
			cls: 'aj-audio-recorder-preview',
			attr: { controls: '', preload: 'metadata' },
		});
		this.previewEl.controls = true;
		if (this.previewUrl) this.previewEl.src = this.previewUrl;
		if (this.elapsedMs <= 0) this.elapsedMs = this.liveElapsed();
		this.state = 'done';
		this.render();
	}

	private retry(): void {
		if (this.saving || this.closed) return;
		if (this.state !== 'done' && this.state !== 'error') return;
		this.clearTick();
		this.stopTracks();
		this.chunks = [];
		this.stopping = false;
		this.errorKind = null;
		this.discardRecording();
		if (!isRecordingSupported()) {
			this.fail('unsupported');
			return;
		}
		this.state = 'idle';
		this.render();
		this.buttonEl.focus();
	}

	private async confirm(): Promise<void> {
		const blob = this.blob;
		if (this.state !== 'done' || !blob || this.saving || this.saved || this.closed) return;
		this.saving = true;
		this.render();
		try {
			const result = await saveAudioRecording(this.app, blob, this.options.folder);
			this.saving = false;
			this.saved = true;
			if (!this.closed) this.render();
			this.options.onSaved(result.link);
			new Notice(strings.entryEditor.recordingAdded);
			if (!this.closed) this.close();
		} catch {
			this.saving = false;
			if (this.closed) return;
			this.render();
			new Notice(strings.entryEditor.recordingSaveFailed);
		}
	}
}
