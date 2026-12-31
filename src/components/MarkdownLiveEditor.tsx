import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { EditorState, type Text } from '@codemirror/state';
import {
	Decoration,
	DecorationSet,
	EditorView,
	keymap,
	ViewPlugin,
	ViewUpdate,
	placeholder,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';

interface MarkdownLiveEditorProps {
	value: string;
	onChange: (value: string) => void;
	placeholderText?: string;
}

export interface MarkdownLiveEditorHandle {
	insert: (before: string, after: string, placeholderText: string) => void;
	focus: () => void;
}

type DecoEntry = { from: number; to: number; deco: Decoration };

/**
 * Build inline "live preview" decorations: Markdown markers are hidden in
 * place and the formatted text is styled, so there is a single editing area
 * instead of a source/preview split.
 */
function buildDecorations(doc: Text): DecorationSet {
	const entries: DecoEntry[] = [];
	const add = (from: number, to: number, deco: Decoration) => entries.push({ from, to, deco });

	for (let lineNo = 1; lineNo <= doc.lines; lineNo++) {
		const line = doc.line(lineNo);
		const text = line.text;
		let offset = 0;

		// Block-level markers
		const heading = text.match(/^(\s*)(#{1,6})(\s+)/);
		const quote = text.match(/^(\s*)(>)(\s?)/);
		const list = text.match(/^(\s*)(?:[-*+]|\d+\.)(\s+)/);

		if (heading) {
			const prefix = heading[1].length + heading[2].length + heading[3].length;
			add(line.from, line.from, Decoration.line({ class: `aj-md-h${heading[2].length}` }));
			add(line.from + heading[1].length, line.from + prefix, Decoration.replace({}));
			offset = prefix;
		} else if (quote) {
			const prefix = quote[1].length + quote[2].length + quote[3].length;
			add(line.from, line.from, Decoration.line({ class: 'aj-md-quote' }));
			add(line.from + quote[1].length, line.from + prefix, Decoration.replace({}));
			offset = prefix;
		} else if (list) {
			const prefix = list[0].length;
			add(line.from, line.from, Decoration.line({ class: 'aj-md-list' }));
			add(line.from, line.from + prefix - list[2].length, Decoration.replace({}));
			offset = prefix;
		}

		// Inline markers
		const rest = text.slice(offset);
		const inline = /\*\*([^*\n]+)\*\*|\*([^*\n]+)\*|__([^_\n]+)__|_([^_\n]+)_|`([^`\n]+)`|\[([^\]\n]+)\]\(([^)\n]+)\)/g;
		let match: RegExpExecArray | null;
		while ((match = inline.exec(rest)) !== null) {
			const start = line.from + offset + match.index;
			const end = start + match[0].length;

			if (match[1] !== undefined || match[3] !== undefined) {
				add(start, start + 2, Decoration.replace({}));
				add(end - 2, end, Decoration.replace({}));
				add(start + 2, end - 2, Decoration.mark({ class: 'aj-md-bold' }));
			} else if (match[2] !== undefined || match[4] !== undefined) {
				add(start, start + 1, Decoration.replace({}));
				add(end - 1, end, Decoration.replace({}));
				add(start + 1, end - 1, Decoration.mark({ class: 'aj-md-italic' }));
			} else if (match[5] !== undefined) {
				add(start, start + 1, Decoration.replace({}));
				add(end - 1, end, Decoration.replace({}));
				add(start + 1, end - 1, Decoration.mark({ class: 'aj-md-code' }));
			} else if (match[6] !== undefined) {
				const labelEnd = start + 1 + match[6].length;
				add(labelEnd, end, Decoration.replace({}));
				add(start, labelEnd, Decoration.mark({ class: 'aj-md-link' }));
			}
		}
	}

	return Decoration.set(entries.map((entry) => entry.deco.range(entry.from, entry.to)), true);
}

const livePreviewPlugin = ViewPlugin.fromClass(
	class {
		decorations: DecorationSet;
		constructor(view: EditorView) {
			this.decorations = buildDecorations(view.state.doc);
		}
		update(update: ViewUpdate) {
			if (update.docChanged) {
				this.decorations = buildDecorations(update.state.doc);
			}
		}
	},
	{ decorations: (plugin) => plugin.decorations }
);

const editorTheme = EditorView.theme({
	'&': {
		backgroundColor: 'transparent',
		color: 'var(--aj-ink)',
		fontSize: '16px',
	},
	'&.cm-focused': { outline: 'none' },
	'.cm-scroller': {
		overflow: 'auto',
		fontFamily: 'inherit',
		lineHeight: '1.8',
	},
	'.cm-content': {
		padding: '12px 4px',
		minHeight: '260px',
		caretColor: 'var(--aj-accent-deep)',
		fontFamily: 'inherit',
	},
	'.cm-line': { padding: '0' },
	'.cm-placeholder': { color: 'var(--aj-muted)', fontStyle: 'italic' },
});

/** A single-area Markdown editor with Obsidian-like Live Preview formatting. */
export const MarkdownLiveEditor = forwardRef<MarkdownLiveEditorHandle, MarkdownLiveEditorProps>(
	({ value, onChange, placeholderText }, ref) => {
		const hostRef = useRef<HTMLDivElement>(null);
		const viewRef = useRef<EditorView | null>(null);
		const onChangeRef = useRef(onChange);
		onChangeRef.current = onChange;

		useEffect(() => {
			const host = hostRef.current;
			if (!host) return;

			const state = EditorState.create({
				doc: value,
				extensions: [
					history(),
					keymap.of([...defaultKeymap, ...historyKeymap]),
					EditorView.lineWrapping,
					livePreviewPlugin,
					placeholder(placeholderText ?? ''),
					editorTheme,
					EditorView.updateListener.of((update) => {
						if (update.docChanged) onChangeRef.current(update.state.doc.toString());
					}),
				],
			});

			const view = new EditorView({ state, parent: host });
			viewRef.current = view;
			return () => {
				view.destroy();
				viewRef.current = null;
			};
			// The editor is created once; external value changes are handled below.
			// eslint-disable-next-line react-hooks/exhaustive-deps
		}, []);

		useEffect(() => {
			const view = viewRef.current;
			if (!view) return;
			const current = view.state.doc.toString();
			if (current === value) return;
			view.dispatch({ changes: { from: 0, to: current.length, insert: value } });
		}, [value]);

		useImperativeHandle(ref, () => ({
			insert(before: string, after: string, placeholderValue: string) {
				const view = viewRef.current;
				if (!view) return;
				const { from, to } = view.state.selection.main;
				const selected = view.state.sliceDoc(from, to) || placeholderValue;
				view.dispatch({
					changes: { from, to, insert: before + selected + after },
					selection: {
						anchor: from + before.length,
						head: from + before.length + selected.length,
					},
				});
				view.focus();
			},
			focus() {
				viewRef.current?.focus();
			},
		}));

		return <div ref={hostRef} className="aj-live-editor" />;
	}
);

MarkdownLiveEditor.displayName = 'MarkdownLiveEditor';
