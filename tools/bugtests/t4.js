globalThis.window = globalThis; require(__dirname + '/../pp/engine.js'); require(__dirname + '/../pp/art.js'); const PP = globalThis.PP;
const bad = [];
const chk = (k, s) => { if (typeof s !== 'string' || !/^\s*<svg[\s\S]*<\/svg>\s*$/.test(s)) bad.push(k + ': not svg ' + String(s).slice(0, 60)); else { if (/undefined|NaN/.test(s)) bad.push(k + ': has undefined/NaN'); const o = (s.match(/<(?!\/|!)[a-zA-Z]+[^>]*[^/]>/g) || []).length; } };
for (const id of Object.keys(PP.SPECIES)) { chk('art ' + id, PP.art(id, { size: 160 })); chk('art flip ' + id, PP.art(id, { flip: true, size: 48 })); }
chk('art unknown', (() => { try { return PP.art('zzz', {}); } catch (e) { return 'THROW ' + e.message; } })());
for (const id of Object.keys(PP.ITEMS)) chk('item ' + id, PP.itemArt(id, 48));
chk('item unknown', (() => { try { return PP.itemArt('zzz'); } catch (e) { return 'THROW ' + e.message; } })());
chk('bush', PP.bushArt(140)); chk('bush default', PP.bushArt());
if (PP.uiArt) for (const k of Object.keys(PP.uiArt)) { const v = PP.uiArt[k]; chk('uiArt ' + k, typeof v === 'function' ? v() : v); }
else console.log('no PP.uiArt');
// duplicate ids across many svgs on one page
const ids = {}; for (const id of Object.keys(PP.SPECIES)) for (const m of PP.art(id, {}).matchAll(/id="([^"]+)"/g)) ids[m[1]] = (ids[m[1]] || 0) + 1;
const dup = Object.entries(ids).filter(([k, v]) => v > 1); if (dup.length) bad.push('svg id reused across species (gradient/filter clash risk): ' + dup.slice(0, 5).map(x => x.join('x')).join(','));
const same = {}; const a1 = PP.art('pikachu', {}), a2 = PP.art('pikachu', {}); for (const m of a1.matchAll(/id="([^"]+)"/g)) if (a2.includes('id="' + m[1] + '"')) same[m[1]] = 1; if (Object.keys(same).length) bad.push('same svg ids on repeated art() calls: ' + Object.keys(same).slice(0, 5));
console.log('uiArt keys', PP.uiArt && Object.keys(PP.uiArt)); console.log(bad.join('\n') || 'art OK');
console.log('sizes', Object.keys(PP.SPECIES).map(id => id + ':' + PP.art(id, {}).length).join(' '));
