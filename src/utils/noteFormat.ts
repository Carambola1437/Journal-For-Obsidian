/**
 * Journal note format.
 *
 * A journal entry is stored as a normal Markdown file, but with a strict
 * layout so that photos, recordings and prose never interleave:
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
 *   ![[recordings/recording-20261220-093000.webm]]
 *
 *   The text of the entry lives here, with no images or recordings in the middle.
 *
 * Embedded links are classified by the target's file extension: links whose
 * target ends in an audio extension (webm, mp3, m4a, aac, wav, ogg, oga, opus,
 * flac, aiff, aif, amr, wma, mka, caf) belong to the `audio` block; every other
 * embed stays in `images`, so existing photo notes behave exactly as before.
 * Audio lines are written after the image lines, each block separated by a
 * blank line.
 *
 * The parser below reads that layout, and the serializer writes it back.
 */

export interface JournalNote {
	/** Frontmatter keys in their original order. */
	frontmatter: Record<string, string>;
	/** Raw image links, in display order (wiki or markdown syntax). */
	images: string[];
	/** Raw audio attachment links, in display order (after the images). */
	audio: string[];
	/** Body text with all image and audio links removed. */
	text: string;
}

const IMAGE_LINK_REGEX = /!\[\[[^\]]+\]\]|!\[[^\]]*\]\([^)]+\)/g;
const FRONTMATTER_REGEX = /^---\s*\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)/;

/** Extensions that make an embed an audio attachment instead of a photo. */
export const AUDIO_EXTENSIONS = new Set([
	'webm', 'mp3', 'm4a', 'aac', 'wav', 'ogg', 'oga', 'opus', 'flac',
	'aiff', 'aif', 'amr', 'wma', 'mka', 'caf',
]);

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

/** Parse a journal Markdown file into photos + recordings + text + frontmatter. */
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
	const audio: string[] = [];
	rest = rest.replace(IMAGE_LINK_REGEX, (link) => {
		if (isAudioLink(link)) audio.push(link);
		else images.push(link);
		return '';
	});

	// Normalise blank lines: embeds were removed, so collapse but keep paragraphs.
	const text = rest
		.replace(/[ \t]+\n/g, '\n')
		.replace(/\n{3,}/g, '\n\n')
		.trim();

	return { frontmatter, images, audio, text };
}

/** Serialize photos + recordings + text + frontmatter back into a Markdown file. */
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

	// Older callers may not provide the audio block yet; treat it as empty so
	// notes without recordings serialize byte-for-byte like before.
	const audioLinks = Array.isArray(note.audio) ? note.audio : [];
	const recordings = audioLinks.length > 0
		? `${audioLinks.join('\n')}\n\n`
		: '';

	return `${frontmatter}${photos}${recordings}${note.text}`;
}

/** Extract the file path from an embed link (for rendering / removal). */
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

/** Build a wiki audio embed link from a vault path. */
export function makeAudioLink(path: string): string {
	return `![[${path}]]`;
}

/** Lower-cased file extension of an embed's target, ignoring query/hash. */
function linkTargetExtension(link: string): string {
	const target = imageLinkTarget(link);
	if (!target) return '';
	const clean = target.split(/[?#]/)[0];
	const name = clean.split('/').pop() ?? '';
	const dot = name.lastIndexOf('.');
	if (dot <= 0) return '';
	return name.slice(dot + 1).toLowerCase();
}

/** Whether an embed link points at an audio attachment (by file extension). */
export function isAudioLink(link: string): boolean {
	return AUDIO_EXTENSIONS.has(linkTargetExtension(link));
}
