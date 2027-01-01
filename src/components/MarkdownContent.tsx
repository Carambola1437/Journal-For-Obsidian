import React, { useEffect, useRef } from 'react';
import { App, Component, MarkdownRenderer } from 'obsidian';
import { openImageLightbox } from '../utils/imageLightbox';

interface MarkdownContentProps {
	app: App;
	markdown: string;
	sourcePath: string;
	className?: string;
}

/**
 * Render Markdown with Obsidian's own renderer so links, callouts and
 * Obsidian-specific syntax behave exactly as they do in the vault.
 */
export const MarkdownContent: React.FC<MarkdownContentProps> = ({
	app,
	markdown,
	sourcePath,
	className,
}) => {
	const containerRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		const el = containerRef.current;
		if (!el) return;

		el.empty();
		const component = new Component();
		component.load();
		void MarkdownRenderer.render(app, markdown, el, sourcePath, component);

		return () => {
			component.unload();
		};
	}, [app, markdown, sourcePath]);

	useEffect(() => {
		const el = containerRef.current;
		if (!el) return;
		const handleImageClick = (event: MouseEvent) => {
			const target = event.target as HTMLElement | null;
			let image = target?.closest('img') as HTMLImageElement | null;
			if (!image) {
				const embed = target?.closest('.internal-embed.image-embed, .image-embed');
				image = (embed?.querySelector('img') as HTMLImageElement | null) ?? null;
			}
			if (!image || !el.contains(image)) return;
			event.preventDefault();
			event.stopPropagation();
			openImageLightbox(image.currentSrc || image.src, image.alt || '', image);
		};
		el.addEventListener('click', handleImageClick, true);
		return () => el.removeEventListener('click', handleImageClick, true);
	}, []);

	return <div ref={containerRef} className={className} />;
};
