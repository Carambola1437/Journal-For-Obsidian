import type { JournalPluginSettings } from '../settings';

/**
 * Interface style switch.
 *
 * - `lucian`  — the refactored Lucian UX/UI look (styles/lucian.css, scoped to body.aj-ui-lucian)
 * - `classic` — the original warm-paper Apple Journal design (styles/app.css)
 *
 * The choice is stored in plugin settings and applied as a class on <body> so
 * that Obsidian modals and the full-screen lightbox (mounted outside the
 * journal view) follow the same style.
 */

export type UiStyle = 'classic' | 'lucian';

export const LUCIAN_STYLE_CLASS = 'aj-ui-lucian';

export function resolveUiStyle(settings?: JournalPluginSettings | null): UiStyle {
	return settings?.uiStyle === 'classic' ? 'classic' : 'lucian';
}

export function applyUiStyle(style: UiStyle): void {
	if (typeof document === 'undefined' || !document.body) return;
	document.body.classList.toggle(LUCIAN_STYLE_CLASS, style === 'lucian');
}

export function isLucianUi(): boolean {
	return typeof document !== 'undefined' && !!document.body && document.body.classList.contains(LUCIAN_STYLE_CLASS);
}
