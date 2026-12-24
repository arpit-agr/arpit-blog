import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FAR, FILM, NEAR, rainURI, splashesURI } from './rain.ts';

test('rain: season.css has it, and its splashes, as drawn here', () => {
	const css = readFileSync(
		new URL('../css/blocks/season.css', import.meta.url),
		'utf8',
	);
	for (const declaration of [
		`--fall: ${NEAR.height}px;\n\t\t--tile: url('${rainURI(NEAR)}');`,
		`--fall: ${FAR.height}px;\n\t\t--tile: url('${rainURI(FAR)}');`,
		`--frames: ${FILM.frames};\n\t\t--frame-height: ${FILM.frameHeight}px;`,
		`--tile: url('${splashesURI()}');`,
	]) {
		assert.ok(css.includes(declaration), `It should have:\n${declaration}`);
	}
});
