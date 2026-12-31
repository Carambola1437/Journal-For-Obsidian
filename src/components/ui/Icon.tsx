import React from 'react';

export type IconName =
	| 'book' | 'calendar' | 'list' | 'plus' | 'chevron-left' | 'chevron-right'
	| 'trash' | 'image' | 'pen' | 'external' | 'flame' | 'words'
	| 'sparkles' | 'bold' | 'italic' | 'heading' | 'link' | 'quote'
	| 'code' | 'map' | 'pin' | 'sun' | 'check' | 'menu' | 'clock'
	| 'minus' | 'crosshair' | 'x';

const PATHS: Record<IconName, React.ReactNode> = {
	book: <><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" /></>,
	calendar: <><rect x="3" y="4" width="18" height="18" rx="3" /><path d="M16 2v4M8 2v4M3 10h18" /></>,
	list: <><path d="M8 6h13M8 12h13M8 18h13" /><circle cx="3.5" cy="6" r=".7" fill="currentColor" /><circle cx="3.5" cy="12" r=".7" fill="currentColor" /><circle cx="3.5" cy="18" r=".7" fill="currentColor" /></>,
	plus: <path d="M12 5v14M5 12h14" />,
	'chevron-left': <path d="m15 18-6-6 6-6" />,
	'chevron-right': <path d="m9 18 6-6-6-6" />,
	trash: <><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v5M14 11v5" /></>,
	image: <><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></>,
	pen: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" /></>,
	external: <><path d="M15 3h6v6M10 14 21 3" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /></>,
	flame: <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1.1-2.1-.2-4.1 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.3 1-3a2.5 2.5 0 0 0 2.5 2.5Z" />,
	words: <><path d="M4 5h16M4 10h10M4 15h16M4 20h10" /></>,
	sparkles: <><path d="m12 3-1.5 4.5L6 9l4.5 1.5L12 15l1.5-4.5L18 9l-4.5-1.5ZM5 16l-.8 2.2L2 19l2.2.8L5 22l.8-2.2L8 19l-2.2-.8ZM19 14l-.8 2.2-2.2.8 2.2.8L19 20l.8-2.2L22 17l-2.2-.8Z" /></>,
	bold: <><path d="M7 4h6a4 4 0 0 1 0 8H7zM7 12h7a4 4 0 0 1 0 8H7z" /></>,
	italic: <><path d="M19 4h-9M14 20H5M15 4 9 20" /></>,
	heading: <><path d="M6 4v16M18 4v16M6 12h12" /></>,
	link: <><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" /><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></>,
	quote: <><path d="M3 21c3 0 7-1 7-8V5H3v8h4c0 4-2 5-4 5ZM14 21c3 0 7-1 7-8V5h-7v8h4c0 4-2 5-4 5Z" /></>,
	code: <><path d="m8 9-3 3 3 3M16 9l3 3-3 3M14 5l-4 14" /></>,
	map: <><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3Z" /><path d="M9 3v15M15 6v15" /></>,
	pin: <><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
	sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
	check: <path d="m5 12 4 4L19 6" />,
	menu: <><circle cx="5" cy="12" r="1" fill="currentColor" /><circle cx="12" cy="12" r="1" fill="currentColor" /><circle cx="19" cy="12" r="1" fill="currentColor" /></>,
	clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
	minus: <path d="M5 12h14" />,
	crosshair: <><circle cx="12" cy="12" r="7" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4" /></>,
	x: <path d="M18 6 6 18M6 6l12 12" />,
};

interface IconProps {
	name: IconName;
	size?: number;
	className?: string;
	strokeWidth?: number;
}

/** Shared, accessible icon set. Decorative icons stay out of the accessibility tree. */
export const Icon: React.FC<IconProps> = ({ name, size = 20, className, strokeWidth = 1.8 }) => (
	<svg
		xmlns="http://www.w3.org/2000/svg"
		width={size}
		height={size}
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		strokeWidth={strokeWidth}
		strokeLinecap="round"
		strokeLinejoin="round"
		className={className}
		aria-hidden="true"
	>
		{PATHS[name]}
	</svg>
);
