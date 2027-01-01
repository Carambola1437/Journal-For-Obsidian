/**
 * Pure zoom / pan math for the full-screen image lightbox.
 *
 * The image is laid out at its fitted ("scale 1") size, centred in the
 * viewport. Zooming applies `translate(tx, ty) scale(scale)` around the image
 * centre, so an image point at offset (u, v) from its centre appears at
 * `viewportCentre + (tx, ty) + scale * (u, v)`.
 */

export interface ZoomState {
	/** Scale relative to the fitted image (1 = fit to screen). */
	scale: number;
	/** Translation of the image centre in CSS pixels. */
	tx: number;
	ty: number;
}

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 8;
/** Scales within this distance of 1 are treated as "fit" (no transform). */
export const FIT_EPSILON = 0.001;

export const FIT_STATE: ZoomState = { scale: 1, tx: 0, ty: 0 };

export function clampScale(scale: number): number {
	if (!Number.isFinite(scale)) return MIN_ZOOM;
	return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, scale));
}

export function isZoomed(state: ZoomState): boolean {
	return state.scale > MIN_ZOOM + FIT_EPSILON;
}

/**
 * Keep the image inside the viewport: when the zoomed image is larger than the
 * viewport its edges never come inside the viewport; when it is smaller than
 * the viewport on an axis it stays centred on that axis.
 */
export function clampPan(
	state: ZoomState,
	baseWidth: number,
	baseHeight: number,
	viewportWidth: number,
	viewportHeight: number
): ZoomState {
	const scale = clampScale(state.scale);
	if (scale <= MIN_ZOOM + FIT_EPSILON || baseWidth <= 0 || baseHeight <= 0) {
		return { scale: MIN_ZOOM, tx: 0, ty: 0 };
	}
	const maxX = Math.max(0, (baseWidth * scale - viewportWidth) / 2);
	const maxY = Math.max(0, (baseHeight * scale - viewportHeight) / 2);
	return {
		scale,
		tx: Math.min(maxX, Math.max(-maxX, state.tx)),
		ty: Math.min(maxY, Math.max(-maxY, state.ty)),
	};
}

/**
 * Zoom to `nextScale` while keeping the image point under (px, py) — viewport
 * coordinates — at the same screen position.
 */
export function zoomAt(
	state: ZoomState,
	nextScale: number,
	px: number,
	py: number,
	viewportWidth: number,
	viewportHeight: number,
	baseWidth: number,
	baseHeight: number
): ZoomState {
	const scale = clampScale(nextScale);
	const cx = viewportWidth / 2;
	const cy = viewportHeight / 2;
	const u = (px - cx - state.tx) / state.scale;
	const v = (py - cy - state.ty) / state.scale;
	return clampPan(
		{
			scale,
			tx: px - cx - scale * u,
			ty: py - cy - scale * v,
		},
		baseWidth,
		baseHeight,
		viewportWidth,
		viewportHeight
	);
}

/**
 * Two-finger pinch. `start` is the state when the second finger went down;
 * `startDistance` / `distance` are the finger distances then and now, and
 * (startMidX, startMidY) / (midX, midY) the midpoints then and now. The image
 * point under the starting midpoint follows the current midpoint.
 */
export function pinchZoom(
	start: ZoomState,
	startDistance: number,
	distance: number,
	startMidX: number,
	startMidY: number,
	midX: number,
	midY: number,
	viewportWidth: number,
	viewportHeight: number,
	baseWidth: number,
	baseHeight: number
): ZoomState {
	if (startDistance <= 0 || distance <= 0) return start;
	const scale = clampScale(start.scale * (distance / startDistance));
	const cx = viewportWidth / 2;
	const cy = viewportHeight / 2;
	const u = (startMidX - cx - start.tx) / start.scale;
	const v = (startMidY - cy - start.ty) / start.scale;
	return clampPan(
		{
			scale,
			tx: midX - cx - scale * u,
			ty: midY - cy - scale * v,
		},
		baseWidth,
		baseHeight,
		viewportWidth,
		viewportHeight
	);
}

/** Pan the zoomed image by a pointer delta (clamped to the viewport). */
export function panBy(
	start: ZoomState,
	dx: number,
	dy: number,
	baseWidth: number,
	baseHeight: number,
	viewportWidth: number,
	viewportHeight: number
): ZoomState {
	return clampPan(
		{ scale: start.scale, tx: start.tx + dx, ty: start.ty + dy },
		baseWidth,
		baseHeight,
		viewportWidth,
		viewportHeight
	);
}

/**
 * Multiplicative zoom factor for a wheel event.
 * - Plain wheel / two-finger trackpad scroll: gentle zoom.
 * - Trackpad pinch (`ctrlKey` wheel events) and touch pinch: faster, because
 *   the deltas are much smaller.
 */
export function wheelZoomFactor(deltaY: number, deltaMode = 0, pinch = false): number {
	let dy = deltaY;
	if (deltaMode === 1) dy *= 16;
	else if (deltaMode === 2) dy *= 400;
	if (!Number.isFinite(dy) || dy === 0) return 1;
	return Math.exp(-dy * (pinch ? 0.01 : 0.002));
}
