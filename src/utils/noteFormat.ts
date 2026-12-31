/**
 * Journal note format.
 *
 * A journal entry is stored as a normal Markdown file, but with a strict
 * layout so that photos and prose never interleave:
 *
 *   ---
 *   date: 2026-12-20
 *   weather: Sunny
 *   location: Shanghai
 *   title: A good day
 *   ---
 *
 *   ![[photos/a.png]]
 *   ![[photos/b.png]]
 *
 *   The text of the entry lives here, with no images in the middle.
 *
 * The parser below reads that layout, and the serializer writes it back.
 */

export interface JournalNote {
	/** Frontmatter keys in their original order. */
	frontmatter: Record<string, string>;
	/** Raw image links, in display order (wiki or markdown syntax). */
	images: string[];
	/** Body text with all image links removed. */
	text: string;
}

const IMAGE_LINK_REGEX = /!\[\[[^\]]+\]\]|!\[[^\]]*\]\([^)]+\)/g;
const FRONTMATTER_REGEX = /^---\s*\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)/;

/** Quote a frontmatter value only when YAML plain scalar would be ambiguous. */
function formatValue(value: string): string {
	const trimmed = value.trim();
	if (!trimmed) return '';
	if (/^["']/.test(trimmed)) return trimmed;
	if (/[:#{}\[\],&*?|>%@`]|^\s|\s$/.test(trimmed)) {
		return `"${trimmed.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
	}
	return trimmed;
}

/** Parse a journal Markdown file into photos + text + frontmatter. */
export function parseJournalNote(content: string): JournalNote {
	let rest = content;
	const frontmatter: Record<string, string> = {};

	const fmMatch = rest.match(FRONTMATTER_REGEX);
	if (fmMatch) {
		for (const line of fmMatch[1].split(/\r?\n/)) {
			const match = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
			if (!match) continue;
			let value = match[2].trim();
			if (
				(value.startsWith('"') && value.endsWith('"')) ||
				(value.startsWith("'") && value.endsWith("'"))
			) {
				value = value.slice(1, -1);
			}
			frontmatter[match[1]] = value;
		}
		rest = rest.slice(fmMatch[0].length);
	}

	const images: string[] = [];
	rest = rest.replace(IMAGE_LINK_REGEX, (link) => {
		images.push(link);
		return '';
	});

	// Normalise blank lines: images were removed, so collapse but keep paragraphs.
	const text = rest
		.replace(/[ \t]+\n/g, '\n')
		.replace(/\n{3,}/g, '\n\n')
		.trim();

	return { frontmatter, images, text };
}

/** Serialize photos + text + frontmatter back into a Markdown file. */
export function serializeJournalNote(note: JournalNote): string {
	const entries = Object.entries(note.frontmatter)
		.filter(([key]) => key.trim().length > 0)
		.map(([key, value]) => `${key}: ${formatValue(value)}`);

	const frontmatter = entries.length > 0
		? `---\n${entries.join('\n')}\n---\n\n`
		: '';

	const photos = note.images.length > 0
		? `${note.images.join('\n')}\n\n`
		: '';

	return `${frontmatter}${photos}${note.text}`;
}

/** Extract the image file path from an image link (for rendering / removal). */
export function imageLinkTarget(link: string): string {
	const wiki = link.match(/^!\[\[([^\]|]+)(?:\|[^\]]*)?\]\]$/);
	if (wiki) return wiki[1].trim();
	const markdown = link.match(/^!\[[^\]]*\]\(([^)]+)\)$/);
	if (markdown) return markdown[1].trim();
	return '';
}

/** Build a wiki image link from a vault path. */
export function makeImageLink(path: string): string {
	return `![[${path}]]`;
}
