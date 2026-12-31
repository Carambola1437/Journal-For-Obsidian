import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// styles.css is generated from two source layers:
//   src/styles/base.css — component primitives, image grids, legacy foundations
//   src/styles/app.css  — design tokens, redesigned home, editor and modals
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (file) => readFileSync(path.join(root, 'src', 'styles', file), 'utf8').trimEnd();

const banner = [
	'/*',
	' * Apple Journal for Obsidian — generated stylesheet.',
	' * Edit src/styles/base.css (component foundations) or src/styles/app.css (interface design).',
	' * Run `npm run build:css` (or `npm run build`) to regenerate this file.',
	' */',
	'',
].join('\n');

writeFileSync(
	path.join(root, 'styles.css'),
	`${banner}${read('base.css')}\n\n${read('app.css')}\n`,
	'utf8'
);
console.log('Built styles.css from src/styles/base.css + src/styles/app.css');
