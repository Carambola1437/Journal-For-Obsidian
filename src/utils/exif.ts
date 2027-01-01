/**
 * Lightweight EXIF reader for photos imported into the journal.
 *
 * Extracts only what the journal needs: the capture date/time and GPS
 * coordinates. No third-party dependency; works in Obsidian desktop and
 * mobile WebViews. Supports JPEG (APP1/Exif), PNG (eXIf), WebP (EXIF chunk)
 * and HEIC/HEIF/AVIF (ISO-BMFF `meta` box → `Exif` item).
 *
 * Values are metadata only — callers decide whether/when to use them.
 */

export interface PhotoMetadata {
	/** Local capture date as YYYY-MM-DD (EXIF DateTimeOriginal). */
	date?: string;
	/** Local capture time as HH:mm. */
	time?: string;
	/**
	 * Place name read from the photo's EXIF ImageDescription (UTF-8).
	 * Apple Journal exports store the photo's place here (e.g. “Cangzhou, Hebei”).
	 */
	place?: string;
	/** WGS-84 latitude in decimal degrees. */
	lat?: number;
	/** WGS-84 longitude in decimal degrees. */
	lon?: number;
}

interface IfdEntry {
	type: number;
	count: number;
	/** Absolute offset of the entry's 4-byte value/offset field. */
	valueOffset: number;
}

const TYPE_SIZES: Record<number, number> = {
	1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8,
};

const TAG_MODEL = 0x0110;
const TAG_IMAGE_DESCRIPTION = 0x010e;
const TAG_DATETIME = 0x0132;
const TAG_EXIF_IFD = 0x8769;
const TAG_GPS_IFD = 0x8825;
const TAG_DATETIME_ORIGINAL = 0x9003;
const TAG_DATETIME_DIGITIZED = 0x9004;

const GPS_LAT_REF = 0x0001;
const GPS_LAT = 0x0002;
const GPS_LON_REF = 0x0003;
const GPS_LON = 0x0004;
const GPS_DATE_STAMP = 0x001d;

class TiffReader {
	readonly little: boolean;
	private readonly view: DataView;
	private readonly tiffStart: number;

	constructor(view: DataView, tiffStart: number) {
		this.view = view;
		this.tiffStart = tiffStart;
		const bom = view.getUint16(tiffStart, false);
		if (bom === 0x4949) this.little = true;
		else if (bom === 0x4d4d) this.little = false;
		else throw new Error('Not a TIFF header');
		if (view.getUint16(tiffStart + 2, this.little) !== 42) throw new Error('Bad TIFF magic');
	}

	readIfd(relativeOffset: number): Map<number, IfdEntry> {
		const map = new Map<number, IfdEntry>();
		const view = this.view;
		const base = this.tiffStart + relativeOffset;
		if (relativeOffset <= 0 || base + 2 > view.byteLength) return map;
		const count = view.getUint16(base, this.little);
		for (let i = 0; i < count; i++) {
			const entry = base + 2 + i * 12;
			if (entry + 12 > view.byteLength) break;
			map.set(view.getUint16(entry, this.little), {
				type: view.getUint16(entry + 2, this.little),
				count: view.getUint32(entry + 4, this.little),
				valueOffset: entry + 8,
			});
		}
		return map;
	}

	/** Absolute offset of the first byte for the given value index. */
	private dataStart(entry: IfdEntry, index = 0): number {
		const size = TYPE_SIZES[entry.type] ?? 1;
		const total = size * entry.count;
		if (total <= 4) return entry.valueOffset + size * index;
		const offset = this.view.getUint32(entry.valueOffset, this.little);
		return this.tiffStart + offset + size * index;
	}

	ascii(entry: IfdEntry): string {
		const view = this.view;
		const size = TYPE_SIZES[entry.type] ?? 1;
		let start: number;
		if (size * entry.count <= 4) start = entry.valueOffset;
		else start = this.tiffStart + view.getUint32(entry.valueOffset, this.little);
		const bytes: number[] = [];
		for (let i = 0; i < entry.count && start + i < view.byteLength; i++) {
			const code = view.getUint8(start + i);
			if (code === 0) break;
			bytes.push(code);
		}
		// EXIF ASCII values are plain 7-bit text, but ImageDescription written by
		// Apple Journal exports is UTF-8 (Chinese place names), so decode as UTF-8.
		if (typeof TextDecoder !== 'undefined') {
			try {
				return new TextDecoder('utf-8').decode(new Uint8Array(bytes)).trim();
			} catch {
				// Fall through to the byte-per-character fallback.
			}
		}
		let text = '';
		for (const code of bytes) {
			text += String.fromCharCode(code);
		}
		return text.trim();
	}

	uint(entry: IfdEntry | undefined): number {
		if (!entry) return NaN;
		const start = this.dataStart(entry);
		if (start < 0 || start + 4 > this.view.byteLength) return NaN;
		if (entry.type === 3) return this.view.getUint16(start, this.little);
		if (entry.type === 4) return this.view.getUint32(start, this.little);
		if (entry.type === 1) return this.view.getUint8(start);
		return NaN;
	}

	rational(entry: IfdEntry, index: number): number {
		const start = this.dataStart(entry, index);
		if (start < 0 || start + 8 > this.view.byteLength) return NaN;
		const numerator = this.view.getUint32(start, this.little);
		const denominator = this.view.getUint32(start + 4, this.little);
		return denominator === 0 ? NaN : numerator / denominator;
	}
}

function parseExifDateTime(raw: string): { date: string; time: string } | null {
	const match = raw.match(/^(\d{4})[:\-](\d{2})[:\-](\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);
	if (!match) return null;
	const year = Number(match[1]);
	const month = Number(match[2]);
	const day = Number(match[3]);
	const hour = Number(match[4]);
	const minute = Number(match[5]);
	if (year < 1800 || year > 3000 || month < 1 || month > 12 || day < 1 || day > 31) return null;
	if (hour > 23 || minute > 59) return null;
	const check = new Date(year, month - 1, day);
	if (check.getFullYear() !== year || check.getMonth() !== month - 1 || check.getDate() !== day) return null;
	return {
		date: `${match[1]}-${match[2]}-${match[3]}`,
		time: `${match[4]}:${match[5]}`,
	};
}

function parseTiff(view: DataView, tiffStart: number): PhotoMetadata {
	const result: PhotoMetadata = {};
	let reader: TiffReader;
	try {
		reader = new TiffReader(view, tiffStart);
	} catch {
		return result;
	}

	let ifd0: Map<number, IfdEntry>;
	try {
		ifd0 = reader.readIfd(view.getUint32(tiffStart + 4, reader.little));
	} catch {
		return result;
	}

	// Place name (ImageDescription in IFD0), e.g. “京南一品” / “Cangzhou, Hebei”.
	const descriptionEntry = ifd0.get(TAG_IMAGE_DESCRIPTION);
	if (descriptionEntry) {
		try {
			const place = reader.ascii(descriptionEntry);
			if (place) result.place = place;
		} catch {
			// Ignore a malformed description; the other fields are still usable.
		}
	}

	// Capture date/time: DateTimeOriginal → DateTimeDigitized → DateTime.
	let dateEntry: IfdEntry | undefined;
	let exifIfd: Map<number, IfdEntry> | null = null;
	try {
		const exifPointer = reader.uint(ifd0.get(TAG_EXIF_IFD));
		if (Number.isFinite(exifPointer) && exifPointer > 0) exifIfd = reader.readIfd(exifPointer);
	} catch {
		exifIfd = null;
	}
	dateEntry = exifIfd?.get(TAG_DATETIME_ORIGINAL) ?? exifIfd?.get(TAG_DATETIME_DIGITIZED) ?? ifd0.get(TAG_DATETIME);
	if (dateEntry) {
		const parsed = parseExifDateTime(reader.ascii(dateEntry));
		if (parsed) {
			result.date = parsed.date;
			result.time = parsed.time;
		}
	}

	// GPS coordinates
	try {
		const gpsPointer = reader.uint(ifd0.get(TAG_GPS_IFD));
		if (Number.isFinite(gpsPointer) && gpsPointer > 0) {
			const gps = reader.readIfd(gpsPointer);
			const latEntry = gps.get(GPS_LAT);
			const lonEntry = gps.get(GPS_LON);
			if (latEntry && lonEntry && latEntry.count >= 3 && lonEntry.count >= 3) {
				const latRef = reader.ascii(gps.get(GPS_LAT_REF) ?? { type: 2, count: 0, valueOffset: 0 }) || 'N';
				const lonRef = reader.ascii(gps.get(GPS_LON_REF) ?? { type: 2, count: 0, valueOffset: 0 }) || 'E';
				const latDeg = reader.rational(latEntry, 0);
				const latMin = reader.rational(latEntry, 1);
				const latSec = reader.rational(latEntry, 2);
				const lonDeg = reader.rational(lonEntry, 0);
				const lonMin = reader.rational(lonEntry, 1);
				const lonSec = reader.rational(lonEntry, 2);
				let lat = latDeg + latMin / 60 + latSec / 3600;
				let lon = lonDeg + lonMin / 60 + lonSec / 3600;
				if (latRef.toUpperCase().startsWith('S')) lat = -lat;
				if (lonRef.toUpperCase().startsWith('W')) lon = -lon;
				const valid = Number.isFinite(lat) && Number.isFinite(lon)
					&& Math.abs(lat) <= 90 && Math.abs(lon) <= 180
					&& !(lat === 0 && lon === 0);
				if (valid) {
					result.lat = lat;
					result.lon = lon;
				}
			}
			// Fallback: GPS date stamp when no EXIF capture date exists.
			if (!result.date) {
				const gpsDate = gps.get(GPS_DATE_STAMP);
				if (gpsDate) {
					const raw = reader.ascii(gpsDate);
					const match = raw.match(/^(\d{4}):(\d{2}):(\d{2})/);
					if (match) {
						const parsed = parseExifDateTime(`${match[1]}:${match[2]}:${match[3]} 00:00:00`);
						if (parsed) result.date = parsed.date;
					}
				}
			}
		}
	} catch {
		// Ignore malformed GPS block.
	}

	return result;
}

// ------------------------------------------------------------------ formats

function fourCC(view: DataView, offset: number): string {
	if (offset < 0 || offset + 4 > view.byteLength) return '';
	return String.fromCharCode(
		view.getUint8(offset), view.getUint8(offset + 1), view.getUint8(offset + 2), view.getUint8(offset + 3)
	);
}

function findJpegTiffStart(view: DataView): number | null {
	const length = view.byteLength;
	let offset = 2;
	while (offset + 4 <= length) {
		if (view.getUint8(offset) !== 0xff) {
			offset++;
			continue;
		}
		const marker = view.getUint8(offset + 1);
		if (marker === 0xff) {
			offset++;
			continue;
		}
		// Standalone markers (SOI, TEM, RST0–RST7)
		if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
			offset += 2;
			continue;
		}
		// SOS / EOI: metadata segments are done.
		if (marker === 0xd9 || marker === 0xda) break;
		if (offset + 4 > length) break;
		const segmentLength = view.getUint16(offset + 2, false);
		if (segmentLength < 2 || offset + 2 + segmentLength > length) break;
		if (marker === 0xe1) {
			const payload = offset + 4;
			if (payload + 6 <= length && fourCC(view, payload) === 'Exif') {
				return payload + 6;
			}
		}
		offset += 2 + segmentLength;
	}
	return null;
}

function parsePng(view: DataView): PhotoMetadata {
	const length = view.byteLength;
	let offset = 8;
	while (offset + 12 <= length) {
		const size = view.getUint32(offset, false);
		const type = fourCC(view, offset + 4);
		if (type === 'eXIf') {
			const start = offset + 8;
			if (start + 8 <= length) return parseTiff(view, start);
			break;
		}
		if (type === 'IEND') break;
		if (size > length) break;
		offset += 12 + size;
	}
	return {};
}

function parseWebp(view: DataView): PhotoMetadata {
	const length = view.byteLength;
	let offset = 12;
	while (offset + 8 <= length) {
		const type = fourCC(view, offset);
		const size = view.getUint32(offset + 4, true);
		const dataStart = offset + 8;
		if (type === 'EXIF') {
			let start = dataStart;
			if (start + 6 <= length && fourCC(view, start) === 'Exif') start += 6;
			if (start + 8 <= length) return parseTiff(view, start);
			break;
		}
		if (size <= 0) break;
		offset = dataStart + size + (size % 2);
	}
	return {};
}

// ------------------------------------------------------------- ISO BMFF (HEIC)

interface IsoBox {
	type: string;
	/** Offset of the first byte after the box header (payload). */
	dataStart: number;
	end: number;
}

function readBox(view: DataView, offset: number, limit: number): IsoBox | null {
	if (offset + 8 > limit) return null;
	let size = view.getUint32(offset, false);
	const type = fourCC(view, offset + 4);
	let header = 8;
	if (size === 1) {
		if (offset + 16 > limit) return null;
		const high = view.getUint32(offset + 8, false);
		const low = view.getUint32(offset + 12, false);
		size = high * 4294967296 + low;
		header = 16;
	} else if (size === 0) {
		size = limit - offset;
	}
	if (size < header || offset + size > limit) return null;
	return { type, dataStart: offset + header, end: offset + size };
}

function readVariable(view: DataView, offset: number, size: number): number {
	let value = 0;
	for (let i = 0; i < size; i++) value = value * 256 + view.getUint8(offset + i);
	return value;
}

interface Extent { offset: number; length: number; }
interface IlocItem { method: number; baseOffset: number; extents: Extent[]; }

function parseHeifExif(view: DataView): PhotoMetadata {
	const length = view.byteLength;
	let meta: IsoBox | null = null;
	let idat: IsoBox | null = null;
	let offset = 0;
	while (offset + 8 <= length) {
		const box = readBox(view, offset, length);
		if (!box) break;
		if (box.type === 'meta') meta = box;
		else if (box.type === 'idat') idat = box;
		offset = box.end;
	}
	if (!meta) return {};

	// `meta` is a FullBox: skip 4 bytes of version/flags before children.
	const childrenStart = meta.dataStart + 4;
	let iinf: IsoBox | null = null;
	let iloc: IsoBox | null = null;
	let cursor = childrenStart;
	while (cursor + 8 <= meta.end) {
		const box = readBox(view, cursor, meta.end);
		if (!box) break;
		if (box.type === 'iinf') iinf = box;
		else if (box.type === 'iloc') iloc = box;
		cursor = box.end;
	}
	if (!iinf || !iloc) return {};

	// Find the item ID whose item_type is 'Exif'.
	const exifIds = new Set<number>();
	try {
		const version = view.getUint8(iinf.dataStart);
		let p = iinf.dataStart + 4;
		const entryCount = version === 0 ? view.getUint16(p, false) : view.getUint32(p, false);
		p += version === 0 ? 2 : 4;
		for (let i = 0; i < entryCount && p + 8 <= iinf.end; i++) {
			const box = readBox(view, p, iinf.end);
			if (!box) break;
			if (box.type === 'infe') {
				const v = view.getUint8(box.dataStart);
				const itemId = v === 3 ? view.getUint32(box.dataStart + 4, false) : view.getUint16(box.dataStart + 4, false);
				const typeOffset = box.dataStart + (v === 3 ? 10 : 8);
				if (fourCC(view, typeOffset) === 'Exif') exifIds.add(itemId);
			}
			p = box.end;
		}
	} catch {
		return {};
	}
	if (exifIds.size === 0) return {};

	// Read iloc to locate the Exif item's bytes.
	const locations = new Map<number, IlocItem>();
	try {
		let p = iloc.dataStart;
		const version = view.getUint8(p);
		p += 4;
		const sizes1 = view.getUint8(p++);
		const sizes2 = view.getUint8(p++);
		const offsetSize = sizes1 >> 4;
		const lengthSize = sizes1 & 0x0f;
		const baseOffsetSize = sizes2 >> 4;
		const indexSize = version === 1 || version === 2 ? sizes2 & 0x0f : 0;
		const itemCount = version < 2 ? view.getUint16(p, false) : view.getUint32(p, false);
		p += version < 2 ? 2 : 4;
		for (let i = 0; i < itemCount && p < iloc.end; i++) {
			const itemId = version < 2 ? view.getUint16(p, false) : view.getUint32(p, false);
			p += version < 2 ? 2 : 4;
			let method = 0;
			if (version === 1 || version === 2) {
				method = view.getUint16(p, false) & 0x0f;
				p += 2;
			}
			p += 2; // data_reference_index
			const baseOffset = readVariable(view, p, baseOffsetSize);
			p += baseOffsetSize;
			const extentCount = view.getUint16(p, false);
			p += 2;
			const extents: Extent[] = [];
			for (let e = 0; e < extentCount; e++) {
				if ((version === 1 || version === 2) && indexSize > 0) p += indexSize;
				const extentOffset = readVariable(view, p, offsetSize);
				p += offsetSize;
				const extentLength = readVariable(view, p, lengthSize);
				p += lengthSize;
				extents.push({ offset: extentOffset, length: extentLength });
			}
			locations.set(itemId, { method, baseOffset, extents });
		}
	} catch {
		return {};
	}

	for (const id of exifIds) {
		const loc = locations.get(id);
		if (!loc) continue;
		const parts: Uint8Array[] = [];
		let total = 0;
		let valid = true;
		for (const extent of loc.extents) {
			let absolute: number;
			if (loc.method === 0) absolute = loc.baseOffset + extent.offset;
			else if (loc.method === 1 && idat) absolute = idat.dataStart + loc.baseOffset + extent.offset;
			else {
				valid = false;
				break;
			}
			if (absolute < 0 || absolute + extent.length > length) {
				valid = false;
				break;
			}
			parts.push(new Uint8Array(view.buffer, view.byteOffset + absolute, extent.length));
			total += extent.length;
		}
		if (!valid || total < 8) continue;
		const bytes = new Uint8Array(total);
		let write = 0;
		for (const part of parts) {
			bytes.set(part, write);
			write += part.length;
		}
		// The Exif item starts with a 4-byte offset to the TIFF header; some
		// writers include an "Exif\0\0" prefix as well. Search the first bytes.
		const scan = Math.min(bytes.length - 8, 32);
		let tiffStart = -1;
		for (let i = 0; i <= scan; i++) {
			const a = bytes[i];
			const b = bytes[i + 1];
			const c = bytes[i + 2];
			const d = bytes[i + 3];
			if ((a === 0x49 && b === 0x49 && c === 0x2a && d === 0x00)
				|| (a === 0x4d && b === 0x4d && c === 0x00 && d === 0x2a)) {
				tiffStart = i;
				break;
			}
		}
		if (tiffStart < 0) continue;
		const sub = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
		const parsed = parseTiff(sub, tiffStart);
		if (parsed.date || parsed.lat !== undefined) return parsed;
	}
	return {};
}

// ------------------------------------------------------------------- public

/** Parse capture time and GPS from an image file's bytes. Never throws. */
export function parsePhotoMetadata(buffer: ArrayBuffer): PhotoMetadata {
	try {
		if (!buffer || buffer.byteLength < 12) return {};
		const view = new DataView(buffer);
		const length = view.byteLength;

		// JPEG
		if (view.getUint8(0) === 0xff && view.getUint8(1) === 0xd8) {
			const tiffStart = findJpegTiffStart(view);
			return tiffStart !== null ? parseTiff(view, tiffStart) : {};
		}

		// PNG
		if (length >= 8 && view.getUint32(0, false) === 0x89504e47 && view.getUint32(4, false) === 0x0d0a1a0a) {
			return parsePng(view);
		}

		// WebP
		if (fourCC(view, 0) === 'RIFF' && fourCC(view, 8) === 'WEBP') {
			return parseWebp(view);
		}

		// HEIC / HEIF / AVIF
		if (fourCC(view, 4) === 'ftyp') {
			const brand = fourCC(view, 8);
			const heifBrands = ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs', 'mif1', 'msf1', 'avif', 'avis'];
			if (heifBrands.includes(brand)) return parseHeifExif(view);
		}
	} catch {
		// Malformed metadata should never break photo import.
	}
	return {};
}
