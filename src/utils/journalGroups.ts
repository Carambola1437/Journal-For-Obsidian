import { App, TFolder } from 'obsidian';
import type { JournalPluginSettings } from '../settings';
import { ensureVaultFolder } from './imageStorage';

/**
 * Journal groups.
 *
 * Folder layout:  <default folder> / <group folder> / <journal notes>
 *
 * A group is a folder with a custom name directly inside the default folder
 * (or at the vault root when the default folder is “scan entire vault”).
 * The first time the plugin is used a single group named 「手记」 is created.
 */

/** Value of the “default folder” setting that means the vault root. */
export const ENTIRE_VAULT = '__entire_vault__';

/** Name of the group created the first time the plugin is used. */
export const DEFAULT_GROUP_NAME = '手记';

const MAX_NAME_LENGTH = 80;
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

/**
 * Trim and validate a user-entered group name.
 * Returns '' when the name is not usable as a folder name.
 */
export function normalizeGroupName(raw: string): string {
	const name = (raw ?? '').trim();
	if (!name || name.length > MAX_NAME_LENGTH) return '';
	if (name === '.' || name === '..') return '';
	if (name.startsWith('.') || name.endsWith('.')) return '';
	if (/[\\/:*?"<>|\u0000-\u001f]/.test(name)) return '';
	if (WINDOWS_RESERVED.test(name)) return '';
	return name;
}

/** Groups configured in settings, in display order (normalized, deduplicated). */
export function getGroups(settings: JournalPluginSettings): string[] {
	const list = Array.isArray(settings.journalGroups) ? settings.journalGroups : [];
	const seen = new Set<string>();
	const groups: string[] = [];
	for (const raw of list) {
		if (typeof raw !== 'string') continue;
		const name = normalizeGroupName(raw);
		if (!name || seen.has(name)) continue;
		seen.add(name);
		groups.push(name);
	}
	return groups;
}

/** The folder that contains the group folders ('' = vault root). */
export function groupRootFolder(settings: JournalPluginSettings): string {
	const raw = settings.defaultFolderPath || settings.folderPath || '';
	if (!raw || raw === ENTIRE_VAULT) return '';
	return raw.replace(/^\/+|\/+$/g, '');
}

/** Vault-relative folder path of a group: `<default folder>/<group>`. */
export function groupFolderPath(settings: JournalPluginSettings, group: string): string {
	const root = groupRootFolder(settings);
	return root ? `${root}/${group}` : group;
}

/** Name of the current group; falls back to the first configured group. */
export function getActiveGroup(settings: JournalPluginSettings): string {
	const groups = getGroups(settings);
	if (groups.length === 0) return DEFAULT_GROUP_NAME;
	return settings.activeGroup && groups.includes(settings.activeGroup) ? settings.activeGroup : groups[0];
}

/** Folder path the journal view shows (the current group's folder). */
export function activeGroupFolderPath(settings: JournalPluginSettings): string {
	return groupFolderPath(settings, getActiveGroup(settings));
}

/**
 * First-use initialisation: make sure there is at least one group (the default
 * 「手记」), a current group, and a default folder (the vault root).
 * Returns true when the settings were changed.
 */
export function ensureDefaultGroup(settings: JournalPluginSettings): boolean {
	let changed = false;
	if (!Array.isArray(settings.journalGroups)) {
		settings.journalGroups = [];
		changed = true;
	}
	const groups = getGroups(settings);
	if (groups.length === 0) {
		settings.journalGroups = [DEFAULT_GROUP_NAME];
		settings.activeGroup = DEFAULT_GROUP_NAME;
		changed = true;
	} else if (settings.journalGroups.length !== groups.length) {
		settings.journalGroups = groups;
		changed = true;
	}
	if (!settings.activeGroup || !groups.includes(settings.activeGroup)) {
		settings.activeGroup = getGroups(settings)[0];
		changed = true;
	}
	if (!settings.defaultFolderPath && !settings.folderPath) {
		settings.defaultFolderPath = ENTIRE_VAULT;
		settings.folderPath = ENTIRE_VAULT;
		changed = true;
	}
	return changed;
}

export type GroupError =
	| 'invalid'
	| 'exists'
	| 'notFound'
	| 'lastGroup'
	| 'createFailed'
	| 'renameFailed';

export interface GroupResult {
	ok: boolean;
	error?: GroupError;
	name?: string;
}

/** Make sure the folder of a group exists in the vault. */
export async function ensureGroupFolder(
	app: App,
	settings: JournalPluginSettings,
	group: string
): Promise<boolean> {
	return ensureVaultFolder(app, groupFolderPath(settings, group));
}

/** Create a group folder under the default folder and add the group to the settings. */
export async function createGroup(
	app: App,
	settings: JournalPluginSettings,
	rawName: string
): Promise<GroupResult> {
	const name = normalizeGroupName(rawName);
	if (!name) return { ok: false, error: 'invalid' };
	const groups = getGroups(settings);
	if (groups.includes(name)) return { ok: false, error: 'exists' };
	const path = groupFolderPath(settings, name);
	const existing = app.vault.getAbstractFileByPath(path);
	if (existing && !(existing instanceof TFolder)) return { ok: false, error: 'exists' };
	const ready = await ensureVaultFolder(app, path);
	if (!ready) return { ok: false, error: 'createFailed' };
	settings.journalGroups = [...groups, name];
	return { ok: true, name };
}

/** Rename a group: rename its folder and keep the settings (and per-folder keys) in sync. */
export async function renameGroup(
	app: App,
	settings: JournalPluginSettings,
	oldName: string,
	rawNewName: string
): Promise<GroupResult> {
	const groups = getGroups(settings);
	if (!groups.includes(oldName)) return { ok: false, error: 'notFound' };
	const name = normalizeGroupName(rawNewName);
	if (!name) return { ok: false, error: 'invalid' };
	if (name === oldName) return { ok: true, name };
	if (groups.includes(name)) return { ok: false, error: 'exists' };

	const oldPath = groupFolderPath(settings, oldName);
	const newPath = groupFolderPath(settings, name);
	const oldFolder = app.vault.getAbstractFileByPath(oldPath);
	if (oldFolder instanceof TFolder) {
		if (app.vault.getAbstractFileByPath(newPath)) return { ok: false, error: 'exists' };
		try {
			await app.vault.rename(oldFolder, newPath);
		} catch {
			return { ok: false, error: 'renameFailed' };
		}
	} else {
		const ready = await ensureVaultFolder(app, newPath);
		if (!ready) return { ok: false, error: 'createFailed' };
	}

	settings.journalGroups = groups.map((group) => (group === oldName ? name : group));
	if (settings.activeGroup === oldName) settings.activeGroup = name;
	if (oldPath !== newPath) {
		const dateFields = settings.folderDateFields;
		if (dateFields && Object.prototype.hasOwnProperty.call(dateFields, oldPath)) {
			if (!Object.prototype.hasOwnProperty.call(dateFields, newPath)) {
				dateFields[newPath] = dateFields[oldPath];
			}
			delete dateFields[oldPath];
		}
		const views = settings.folderJournalViews;
		if (views && Object.prototype.hasOwnProperty.call(views, oldPath)) {
			if (!Object.prototype.hasOwnProperty.call(views, newPath)) {
				views[newPath] = views[oldPath];
			}
			delete views[oldPath];
		}
	}
	return { ok: true, name };
}

/**
 * Remove a group from the list. The folder and its notes are kept on disk, so
 * the group can be added again later.
 */
export function removeGroup(settings: JournalPluginSettings, name: string): GroupResult {
	const groups = getGroups(settings);
	if (!groups.includes(name)) return { ok: false, error: 'notFound' };
	if (groups.length <= 1) return { ok: false, error: 'lastGroup' };
	settings.journalGroups = groups.filter((group) => group !== name);
	if (settings.activeGroup === name) settings.activeGroup = settings.journalGroups[0];
	return { ok: true, name };
}

/** Switch the current group. */
export function setActiveGroup(settings: JournalPluginSettings, name: string): GroupResult {
	const groups = getGroups(settings);
	if (!groups.includes(name)) return { ok: false, error: 'notFound' };
	settings.activeGroup = name;
	return { ok: true, name };
}

/**
 * Move group folders when the default folder changes: `<old root>/<group>`
 * follows to `<new root>/<group>` when the destination does not exist yet.
 * Per-folder settings keys follow the folder.
 */
export async function relocateGroupFolders(
	app: App,
	before: JournalPluginSettings,
	after: JournalPluginSettings
): Promise<void> {
	const newRoot = groupRootFolder(after);
	for (const group of getGroups(after)) {
		const from = groupFolderPath(before, group);
		const to = groupFolderPath(after, group);
		if (from === to) continue;
		const dateFields = after.folderDateFields;
		if (dateFields && Object.prototype.hasOwnProperty.call(dateFields, from)) {
			if (!Object.prototype.hasOwnProperty.call(dateFields, to)) dateFields[to] = dateFields[from];
			delete dateFields[from];
		}
		const source = app.vault.getAbstractFileByPath(from);
		if (!(source instanceof TFolder)) continue;
		if (app.vault.getAbstractFileByPath(to)) continue;
		try {
			if (newRoot) await ensureVaultFolder(app, newRoot);
			await app.vault.rename(source, to);
		} catch {
			// Leave the folder where it is; it can be moved manually.
		}
	}
}

/**
 * Date field for a folder: the folder's own entry, else the default folder's,
 * else the vault-wide (`__entire_vault__`) entry.
 */
export function resolveDateFieldForFolder(
	settings: JournalPluginSettings | null | undefined,
	folderPath: string | null | undefined
): string | undefined {
	const fields = settings?.folderDateFields || {};
	if (folderPath && Object.prototype.hasOwnProperty.call(fields, folderPath)) return fields[folderPath];
	const root = settings ? groupRootFolder(settings) : '';
	if (root && Object.prototype.hasOwnProperty.call(fields, root)) return fields[root];
	if (Object.prototype.hasOwnProperty.call(fields, ENTIRE_VAULT)) return fields[ENTIRE_VAULT];
	return undefined;
}
