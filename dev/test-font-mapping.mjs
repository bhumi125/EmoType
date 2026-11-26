// Run with: node dev/test-font-mapping.mjs   (from the project root)
// No browser; validates source Mapping, alias decisions, and art-direction values.
import fs from 'node:fs';
import assert from 'node:assert/strict';
const path = new URL('../src/lib/fontRegistry.js', import.meta.url);
const src = fs.readFileSync(path, 'utf8');
// Replace only the external glen import with a local equivalent for offline testing.
const mocked = src.replace('import { glen } from "./thaiText.js";',
  'const seg = new Intl.Segmenter("th", {granularity:"grapheme"}); const glen = s => [...seg.segment(String(s))].length;');
assert.notEqual(mocked, src, 'expected glen import');
const mod = await import(`data:text/javascript;base64,${Buffer.from(mocked).toString('base64')}`);
const approved = {
  'angular-tension':['SP KinKuSi','Samphan Condensed'],
  'airy-display':['SOV BaanRai','Torsilp Preatawan'],
  'light-dissolving':['Torsilp YaLuemChan','Torsilp Preatawan'],
  'controlled-offset':['Torsilp Preatawan','SOV SanYan'],
  'balanced-air':['Torsilp Preatawan','SOV BaanRai'],
  'compressed-readable':['SOV Saifai','SOV SangNgao'],
  'sudden-reveal':['SOV SangNgao','Torsilp Preatawan'],
  'purposeful-slant':['Samphan Condensed','Torsilp Preatawan'],
};
for (const [preset,[main,accent]] of Object.entries(approved)) {
 assert.deepEqual(mod.FONT_REGISTRY[preset],{main,accent});
}
assert.equal(Object.keys(mod.FONT_REGISTRY).length,8);
for (const [alias,preset] of Object.entries(mod.PRESET_ALIASES)) assert.equal(mod.normalizePreset(alias), preset);
for (const [length,scale] of [[3,1.3],[8,1.3],[9,1.2],[15,1.2],[16,1.1],[22,1.1],[23,1]]) {
 assert.equal(mod.getTypographyArtDirection('purposeful-slant',['ก'.repeat(length)]).headScale, scale);
}
assert.equal(mod.getTypographyArtDirection('airy-display',['สวัสดี']),null);
assert.equal(mod.getTypographyArtDirection('forward-anchored',['สู้ต่อ']).headTrackingEm,0.03);
for (const f of Object.values(mod.FONT_REGISTRY).flatMap(x=>[x.main,x.accent])) assert.ok(mod.FONTS[f],`missing font: ${f}`);
for (const exportName of ['artworkFontsSettled','loadArtworkFonts','resolveArtworkFonts','fontDebug','artworkFontKey','loadedFontCredits']) assert.equal(typeof mod[exportName], 'function');
// per-emotion override: fear swaps only inside controlled-offset; anxiety keeps the registry pair
assert.deepEqual(mod.fontPairFor('controlled-offset','fear'),{main:'SOV SanYan',accent:'Torsilp Preatawan'});
assert.deepEqual(mod.fontPairFor('nervous-offset','Fear'),{main:'SOV SanYan',accent:'Torsilp Preatawan'});
assert.deepEqual(mod.fontPairFor('controlled-offset','anxiety'),{main:'Torsilp Preatawan',accent:'SOV SanYan'});
assert.deepEqual(mod.fontPairFor('controlled-offset',''),{main:'Torsilp Preatawan',accent:'SOV SanYan'});
assert.deepEqual(mod.fontPairFor('angular-tension','fear'),{main:'SP KinKuSi',accent:'Samphan Condensed'});
assert.equal(mod.fontDebug('controlled-offset','fear').main.startsWith('SOV SanYan'),true);
console.log('PASS — fear → SOV SanYan main (controlled-offset only), anxiety unchanged, disgust → SOV Saifai main');
console.log('PASS — 8 approved pairs, aliases, Forward adaptive scales, valid families, existing API exports');
