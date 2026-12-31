import { useEffect, type RefObject } from 'react';

/** Close a popover when the user clicks or focuses outside of it. */
export function useClickOutside<T extends HTMLElement>(
	ref: RefObject<T>,
	active: boolean,
	onOutside: () => void
): void {
	useEffect(() => {
		if (!active) return;
		const handlePointer = (event: MouseEvent) => {
			if (!ref.current?.contains(event.target as Node)) onOutside();
		};
		const handleEscape = (event: KeyboardEvent) => {
			if (event.key === 'Escape') onOutside();
		};
		document.addEventListener('mousedown', handlePointer);
		document.addEventListener('keydown', handleEscape);
		return () => {
			document.removeEventListener('mousedown', handlePointer);
			document.removeEventListener('keydown', handleEscape);
		};
	}, [ref, active, onOutside]);
}
