/**
 * Internationalization for Journal View plugin
 * Uses Obsidian's language setting for automatic locale detection
 */
import { getLanguage } from 'obsidian';
import { STRINGS_EN, type StringsType } from './locales/en';
import { STRINGS_FR } from './locales/fr';
import { STRINGS_ZH_CN } from './locales/zh_cn';
import { STRINGS_ZH_TW } from './locales/zh_tw';
import { STRINGS_JA } from './locales/ja';
import { STRINGS_DE } from './locales/de';
import { STRINGS_ES } from './locales/es';
import { STRINGS_KO } from './locales/ko';
import { STRINGS_PT } from './locales/pt';
import { STRINGS_RU } from './locales/ru';
import { STRINGS_IT } from './locales/it';

const LANGUAGE_MAP: Record<string, StringsType> = {
	en: STRINGS_EN,
	'en-us': STRINGS_EN,
	'en-gb': STRINGS_EN,
	fr: STRINGS_FR,
	'fr-fr': STRINGS_FR,
	fr_fr: STRINGS_FR,
	zh: STRINGS_ZH_CN,
	'zh-cn': STRINGS_ZH_CN,
	zh_cn: STRINGS_ZH_CN,
	'zh-hans': STRINGS_ZH_CN,
	'zh-tw': STRINGS_ZH_TW,
	zh_tw: STRINGS_ZH_TW,
	'zh-hant': STRINGS_ZH_TW,
	'zh-hk': STRINGS_ZH_TW,
	ja: STRINGS_JA,
	de: STRINGS_DE,
	'de-de': STRINGS_DE,
	es: STRINGS_ES,
	'es-es': STRINGS_ES,
	ko: STRINGS_KO,
	'ko-kr': STRINGS_KO,
	pt: STRINGS_PT,
	'pt-br': STRINGS_PT,
	'pt-pt': STRINGS_PT,
	ru: STRINGS_RU,
	it: STRINGS_IT,
};

function resolveLocale(): string {
	const raw = getLanguage() || 'en';
	const normalized = raw.toLowerCase().replace('_', '-');
	return normalized in LANGUAGE_MAP ? normalized : 'en';
}

const currentLocale = resolveLocale();
export const strings: StringsType = LANGUAGE_MAP[currentLocale] ?? STRINGS_EN;

export function getCurrentLanguage(): string {
	return getLanguage() || 'en';
}
