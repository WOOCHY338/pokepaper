globalThis.window = globalThis; require(__dirname + '/../pp/engine.js'); const PP = globalThis.PP;
for (const s of Object.values(PP.SPECIES)) console.log(s.id, s.name, s.types.join('/'), JSON.stringify(s.base), 'rar', s.rarity, 'cr', s.catchRate, s.legendary ? 'L' : '', 'moves', s.learnset.map(x => x[0] + ':' + PP.MOVES[x[1]].name).join(','));
for (const it of Object.values(PP.ITEMS)) console.log(it.id, it.name, it.kind, it.desc);
