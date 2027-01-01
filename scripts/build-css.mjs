import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// styles.css is generated from four source layers:
//   src/styles/base.css   — component primitives, image grids, legacy foundations
//   src/styles/app.css    — classic interface design layer (always active)
//   src/styles/audio.css  — recorder dialog + attached recordings list
//   src/styles/lucian.css — optional Lucian UX/UI layer, scoped to body.aj-ui-lucian
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (file) => readFileSync(path.join(root, 'src', 'styles', file), 'utf8').trimEnd();

const banner = [
	'/*',
	' * Apple Journal for Obsidian — generated stylesheet.',
	' * Edit src/styles/base.css, src/styles/app.css, src/styles/audio.css or src/styles/lucian.css (Lucian tokens).',
	' * Run `npm run build:css` (or `npm run build`) to regenerate this file.',
	' */',
	'',
].join('\n');

const built = `${banner}${read('base.css')}\n\n${read('app.css')}\n\n${read('audio.css')}\n\n${read('lucian.css')}\n`;
writeFileSync(path.join(root, 'styles.css'), built, 'utf8');

// The design-workbench preview pages live in design/preview and may be opened
// with that folder as the root (so ../../styles.css cannot resolve). Keep a
// copy next to them so the preview always loads the real built stylesheet.
const previewDir = path.join(root, 'design', 'preview');
mkdirSync(previewDir, { recursive: true });
writeFileSync(path.join(previewDir, 'styles.css'), built, 'utf8');

console.log('Built styles.css from src/styles/base.css + src/styles/app.css + src/styles/audio.css + src/styles/lucian.css (+ design/preview/styles.css copy)');
