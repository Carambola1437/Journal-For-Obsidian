import React, { useEffect, useRef } from 'react';
import { App, Component, MarkdownRenderer } from 'obsidian';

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

	return <div ref={containerRef} className={className} />;
};
