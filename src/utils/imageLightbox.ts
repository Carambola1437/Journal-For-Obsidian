import { strings } from '../i18n';
import { isLucianUi } from './uiStyle';
import {
	FIT_STATE,
	clampPan,
	isZoomed,
	panBy,
	pinchZoom,
	wheelZoomFactor,
	zoomAt,
	type ZoomState,
} from './imageZoom';

/**
 * Full-screen image preview.
 *
 * No visible chrome or buttons: clicking the image opens a dark overlay and
 * clicking anywhere (or pressing Escape) closes it. Works on desktop and
 * mobile, and uses the original image URL rather than a thumbnail.
 *
 * Zooming: the mouse wheel / trackpad scroll zooms around the pointer, a
 * trackpad pinch (`ctrlKey` wheel) or two-finger touch pinch zooms around the
 * fingers, and dragging pans the zoomed image. Clicking without dragging still
 * closes the preview (and Escape always does).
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

	/* ------------------------------------------------------------------ */
	/* Zoom & pan: wheel / trackpad pinch / touch pinch / drag             */
	/* ------------------------------------------------------------------ */

	let zoom: ZoomState = FIT_STATE;
	// Active pointers on the overlay (1 = pan or tap, 2 = pinch).
	const pointers = new Map<number, { x: number; y: number }>();
	let pinchStart: { distance: number; midX: number; midY: number; state: ZoomState } | null = null;
	let panStart: { x: number; y: number; state: ZoomState } | null = null;
	let dragMoved = false;
	let pinching = false;
	// A drag or pinch just ended: ignore the click the browser synthesises after it.
	let suppressClickUntil = 0;

	const baseWidth = (): number => image.offsetWidth || image.naturalWidth || 0;
	const baseHeight = (): number => image.offsetHeight || image.naturalHeight || 0;

	const applyZoom = (): void => {
		zoom = clampPan(zoom, baseWidth(), baseHeight(), window.innerWidth, window.innerHeight);
		const zoomed = isZoomed(zoom);
		overlay.classList.toggle('is-zoomed', zoomed);
		if (!zoomed) {
			// Back at fit: drop the inline transform so the CSS rules (and the
			// open/close transitions) apply again.
			image.style.transition = '';
			image.style.transform = '';
			return;
		}
		// The lightbox has no transition while zooming — the wheel/pinch must
		// track the pointer immediately (the open animation is unaffected).
		image.style.transition = 'none';
		image.style.transform = `translate(${zoom.tx.toFixed(2)}px, ${zoom.ty.toFixed(2)}px) scale(${zoom.scale.toFixed(4)})`;
	};

	const onWheel = (event: WheelEvent): void => {
		event.preventDefault();
		event.stopPropagation();
		if (!image.complete || image.naturalWidth === 0) return;
		const factor = wheelZoomFactor(event.deltaY, event.deltaMode, event.ctrlKey);
		if (!Number.isFinite(factor) || factor === 1) return;
		zoom = zoomAt(
			zoom,
			zoom.scale * factor,
			event.clientX,
			event.clientY,
			window.innerWidth,
			window.innerHeight,
			baseWidth(),
			baseHeight()
		);
		applyZoom();
	};

	const onPointerDown = (event: PointerEvent): void => {
		if (event.pointerType === 'mouse' && event.button !== 0) return;
		try {
			overlay.setPointerCapture(event.pointerId);
		} catch {
			// Pointer capture is an optimisation; dragging still works without it.
		}
		pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
		dragMoved = false;
		if (pointers.size === 2) {
			const [a, b] = Array.from(pointers.values());
			pinchStart = {
				distance: Math.hypot(a.x - b.x, a.y - b.y),
				midX: (a.x + b.x) / 2,
				midY: (a.y + b.y) / 2,
				state: zoom,
			};
			panStart = null;
			pinching = true;
		} else if (pointers.size === 1 && isZoomed(zoom)) {
			panStart = { x: event.clientX, y: event.clientY, state: zoom };
		} else {
			panStart = null;
		}
	};

	const onPointerMove = (event: PointerEvent): void => {
		if (!pointers.has(event.pointerId)) return;
		pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

		if (pointers.size >= 2 && pinchStart) {
			const [a, b] = Array.from(pointers.values());
			const distance = Math.hypot(a.x - b.x, a.y - b.y);
			const midX = (a.x + b.x) / 2;
			const midY = (a.y + b.y) / 2;
			zoom = pinchZoom(
				pinchStart.state,
				pinchStart.distance,
				distance,
				pinchStart.midX,
				pinchStart.midY,
				midX,
				midY,
				window.innerWidth,
				window.innerHeight,
				baseWidth(),
				baseHeight()
			);
			applyZoom();
			return;
		}

		if (pointers.size === 1 && panStart) {
			const dx = event.clientX - panStart.x;
			const dy = event.clientY - panStart.y;
			if (!dragMoved && Math.hypot(dx, dy) > 4) {
				dragMoved = true;
				overlay.classList.add('is-panning');
			}
			if (!dragMoved) return;
			zoom = panBy(
				panStart.state,
				dx,
				dy,
				baseWidth(),
				baseHeight(),
				window.innerWidth,
				window.innerHeight
			);
			applyZoom();
		}
	};

	const endPointer = (event: PointerEvent): void => {
		if (!pointers.has(event.pointerId)) return;
		pointers.delete(event.pointerId);
		try {
			overlay.releasePointerCapture(event.pointerId);
		} catch {
			// ignore
		}
		overlay.classList.remove('is-panning');
		if (pointers.size < 2) pinchStart = null;
		if (pointers.size === 1) {
			// One finger lifted after a pinch: keep panning with the other one.
			const [remaining] = Array.from(pointers.values());
			panStart = isZoomed(zoom) ? { x: remaining.x, y: remaining.y, state: zoom } : null;
		} else {
			panStart = null;
		}
		if (pointers.size === 0) {
			if (dragMoved || pinching) suppressClickUntil = Date.now() + 350;
			dragMoved = false;
			pinching = false;
		}
	};

	overlay.addEventListener('wheel', onWheel, { passive: false });
	overlay.addEventListener('pointerdown', onPointerDown);
	overlay.addEventListener('pointermove', onPointerMove);
	overlay.addEventListener('pointerup', endPointer);
	overlay.addEventListener('pointercancel', endPointer);

	overlay.addEventListener('click', (event) => {
		event.preventDefault();
		event.stopPropagation();
		// A drag / pinch is not a click: only a clean click (or tap) closes.
		if (Date.now() < suppressClickUntil) return;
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
