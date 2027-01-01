import { strings } from '../i18n';
import { isLucianUi } from './uiStyle';

/**
 * Full-screen image preview.
 *
 * No visible chrome or buttons: clicking the image opens a dark overlay and
 * clicking anywhere (or pressing Escape) closes it. Works on desktop and
 * mobile, and uses the original image URL rather than a thumbnail.
 *
 * Lucian 061 (thumbnail-to-lightbox zoom, MIT © Seokwoooo) — when the clicked
 * element is supplied, the photo starts at that thumbnail's rect and grows to
 * its fitted full-screen size.
 */

interface ActiveLightbox {
	overlay: HTMLDivElement;
	keyHandler: (event: KeyboardEvent) => void;
	previousFocus: HTMLElement | null;
	previousOverflow: string;
}

let activeLightbox: ActiveLightbox | null = null;

export function closeImageLightbox(): void {
	if (!activeLightbox) return;
	const { overlay, keyHandler, previousFocus, previousOverflow } = activeLightbox;
	activeLightbox = null;
	document.removeEventListener('keydown', keyHandler, true);
	document.body.style.overflow = previousOverflow;
	overlay.remove();
	if (previousFocus && document.contains(previousFocus)) {
		try {
			previousFocus.focus({ preventScroll: true });
		} catch {
			// Focus restore is best-effort only.
		}
	}
}

type LightboxOrigin = Element | DOMRect | null | undefined;

function resolveOriginRect(origin: LightboxOrigin): DOMRect | null {
	if (!origin) return null;
	try {
		if (typeof (origin as Element).getBoundingClientRect === 'function') {
			const rect = (origin as Element).getBoundingClientRect();
			return rect.width > 0 && rect.height > 0 ? rect : null;
		}
		const rect = origin as DOMRect;
		if (typeof rect.width === 'number' && typeof rect.height === 'number' && rect.width > 0 && rect.height > 0) {
			return rect;
		}
	} catch {
		// Fall back to a plain fade when the origin cannot be measured.
	}
	return null;
}

/** Open an image at full screen. Clicking anywhere or Escape closes it. */
export function openImageLightbox(url: string, alt = '', origin?: LightboxOrigin): void {
	if (!url) return;
	closeImageLightbox();

	// The thumbnail-to-lightbox zoom is part of the Lucian layer; classic keeps its fade.
	const originRect = isLucianUi() ? resolveOriginRect(origin) : null;
	const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
	const previousOverflow = document.body.style.overflow;
	const overlay = document.createElement('div');
	overlay.className = 'aj-lightbox';
	overlay.tabIndex = -1;
	overlay.setAttribute('role', 'dialog');
	overlay.setAttribute('aria-modal', 'true');
	overlay.setAttribute('aria-label', alt || strings.entryEditor.viewImage);

	const image = document.createElement('img');
	image.className = 'aj-lightbox-image';
	image.alt = alt;
	image.draggable = false;
	image.decoding = 'async';

	const keyHandler = (event: KeyboardEvent): void => {
		if (event.key !== 'Escape') return;
		event.preventDefault();
		event.stopPropagation();
		closeImageLightbox();
	};
	overlay.addEventListener('click', (event) => {
		event.preventDefault();
		event.stopPropagation();
		closeImageLightbox();
	});
	image.addEventListener('error', () => closeImageLightbox());

	overlay.appendChild(image);
	document.body.appendChild(overlay);
	document.body.style.overflow = 'hidden';
	document.addEventListener('keydown', keyHandler, true);
	activeLightbox = { overlay, keyHandler, previousFocus, previousOverflow };
	image.src = url;
	overlay.focus({ preventScroll: true });
	// Show the dark overlay immediately (the fade comes from the class change).
	void overlay.offsetWidth;
	overlay.classList.add('is-open');

	const reduceMotion = typeof window.matchMedia === 'function'
		&& window.matchMedia('(prefers-reduced-motion: reduce)').matches;

	const reveal = () => {
		if (!activeLightbox || activeLightbox.overlay !== overlay) return;
		const vw = window.innerWidth;
		const vh = window.innerHeight;
		const naturalWidth = image.naturalWidth || 0;
		const naturalHeight = image.naturalHeight || 0;
		if (originRect && !reduceMotion && naturalWidth > 0 && naturalHeight > 0) {
			const padding = 12;
			const fit = Math.min((vw - padding * 2) / naturalWidth, (vh - padding * 2) / naturalHeight);
			const fitWidth = naturalWidth * fit;
			const fitHeight = naturalHeight * fit;
			if (fitWidth > 0 && fitHeight > 0) {
				const dx = originRect.left + originRect.width / 2 - vw / 2;
				const dy = originRect.top + originRect.height / 2 - vh / 2;
				const scale = Math.max(0.05, Math.min(originRect.width / fitWidth, originRect.height / fitHeight));
				image.style.transition = 'none';
				image.style.opacity = '0';
				image.style.transform = `translate(${dx}px, ${dy}px) scale(${scale})`;
				void image.offsetWidth;
				image.style.transition = '';
				image.style.transform = '';
				image.style.opacity = '';
				return;
			}
		}
	};

	if (image.complete && image.naturalWidth > 0) {
		reveal();
	} else {
		image.addEventListener('load', reveal, { once: true });
	}
}
