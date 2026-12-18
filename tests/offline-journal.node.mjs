// Dependency-free regression tests. Run with node --experimental-vm-modules --test tests/offline-journal.node.mjs.
// Node's type stripper loads the actual journal implementation; native storage and validation are stubs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { stripTypeScriptTypes } from 'node:module';

const root = process.env.FLORA_TEST_ROOT || process.cwd();
async function makeJournal(initial, delay = false, sharedStore = undefined) {
  let value = initial; let writes = 0; let failWrites = 0;
  const tick = () => delay ? new Promise(resolve => setTimeout(resolve, 2)) : Promise.resolve();
  const store = sharedStore ?? { getItem: async () => { const snapshot = value; await tick(); return snapshot; }, setItem: async (_key, next) => { await tick(); if (failWrites > 0) { failWrites--; throw new Error("storage unavailable"); } value = next; writes++; } };
  const modules = {
    '@react-native-async-storage/async-storage': { default: store },
    'react-native': { Platform: { OS: 'web' } },
    'expo-sqlite': { openDatabaseAsync: () => { throw Error('unexpected sqlite'); } },
    '@shared/plant-analysis': { makeSafeFallback: () => ({ mode: 'safe_fallback' }), normalizeStoredPlantAnalysis: value => ({ ...value, mode: 'safe_fallback' }) },
    '@shared/plant-analysis-fixture': { getDemoPlantAnalysis: () => ({ mode: 'fixture' }) },
  };
  const src = await readFile(resolve(root, 'lib/journal-store.ts'), 'utf8');
  const mod = new vm.SourceTextModule(stripTypeScriptTypes(src));
  await mod.link(async (name) => {
    if (!modules[name]) throw new Error(`Unexpected import ${name}`);
    const exports = modules[name];
    return new vm.SyntheticModule(Object.keys(exports), function () { for (const [k, v] of Object.entries(exports)) this.setExport(k, v); });
  });
  await mod.evaluate();
  return { api: mod.namespace, get value() { return value; }, set value(v) { value = v; }, get writes() { return writes; }, failNextWrite() { failWrites++; } };
}

for (const raw of ['{broken', '', '{"plants":[],"scans":{}}']) {
  test(`unlesbarer Inhalt bleibt unverändert: ${JSON.stringify(raw)}`, async () => {
    const journal = await makeJournal(raw);
    await assert.rejects(journal.api.listPlants());
    assert.equal(journal.value, raw); assert.equal(journal.writes, 0);
    await assert.rejects(journal.api.createPlant('Test'));
    assert.equal(journal.value, raw); assert.equal(journal.writes, 0);
  });
}
test('fehlender Schlüssel erzeugt ein leeres Journal und nur dann', async () => {
  const journal = await makeJournal(null);
  const plants = await journal.api.listPlants();
  assert.deepEqual(plants, []); assert.equal(journal.writes, 1);
});
test('nach Beheben beschädigter Daten ist erneutes Laden möglich', async () => {
  const journal = await makeJournal('broken');
  await assert.rejects(journal.api.listPlants());
  journal.value = JSON.stringify({plants: [], scans: []});
  const plants = await journal.api.listPlants();
  assert.deepEqual(plants, []); assert.equal(journal.writes, 0);
});
test('lesbares Journal kann weiter verwendet und ergänzt werden', async () => {
  const raw = JSON.stringify({plants: [], scans: []});
  const journal = await makeJournal(raw);
  const plant = await journal.api.createPlant('Minze');
  assert.equal(plant.name, 'Minze'); assert.equal(JSON.parse(journal.value).plants[0].name, 'Minze');
});

test('Originalanalyse wird beim Anlegen eines anderen Profils nicht überschrieben', async () => {
  const analysis = { mode: 'live', oldField: 'unverändert' };
  const raw = JSON.stringify({ plants: [{ id:'old', name:'Alt' }], scans: [{ id:'s', plantId:'old', analysis, completedActions: [] }] });
  const journal = await makeJournal(raw);
  const displayed = await journal.api.listRecentScans();
  assert.equal(displayed[0].analysis.mode, 'safe_fallback');
  await journal.api.createPlant('Neu');
  assert.deepEqual(JSON.parse(journal.value).scans[0].analysis, analysis);
});
test('Originalanalyse bleibt beim Speichern eines neuen Scans erhalten', async () => {
  const analysis = { mode: 'live', oldField: 'unverändert' };
  const journal = await makeJournal(JSON.stringify({plants:[{id:'old',name:'Alt'}],scans:[{id:'s',plantId:'old',analysis,completedActions:[]}]}));
  await journal.api.saveScan('old', [], { mode:'live' }, {});
  assert.deepEqual(JSON.parse(journal.value).scans.find(s => s.id === 's').analysis, analysis);
});
test('Originalanalyse bleibt beim Abhaken einer Maßnahme erhalten', async () => {
  const analysis = { mode: 'live', oldField: 'unverändert' };
  const journal = await makeJournal(JSON.stringify({plants:[{id:'old',name:'Alt'}],scans:[{id:'s',plantId:'old',analysis,completedActions:[]}]}));
  await journal.api.setActionCompleted('s', 'action-1', true);
  const saved = JSON.parse(journal.value).scans[0];
  assert.deepEqual(saved.analysis, analysis); assert.deepEqual(saved.completedActions,['action-1']);
});

test('gleichzeitige Profiländerungen innerhalb einer Instanz gehen nicht verloren', async () => {
  const journal = await makeJournal(JSON.stringify({plants:[],scans:[]}), true);
  await journal.api.initializeJournal();
  await Promise.all(Array.from({length:12}, (_, i) => journal.api.createPlant(`Profil ${i}`)));
  const saved = JSON.parse(journal.value); assert.equal(saved.plants.length,12);
  assert.equal(new Set(saved.plants.map(p => p.name)).size,12);
});
test('gleichzeitiges Abhaken unterschiedlicher Maßnahmen bleibt erhalten', async () => {
  const journal = await makeJournal(JSON.stringify({plants:[{id:'p',name:'P'}],scans:[{id:'s',plantId:'p',analysis:{mode:'live'},completedActions:[]}]}),true);
  await journal.api.initializeJournal();
  await Promise.all([journal.api.setActionCompleted('s','a',true),journal.api.setActionCompleted('s','b',true)]);
  assert.deepEqual(JSON.parse(journal.value).scans[0].completedActions.sort(), ['a','b']);
});

test('Warteschlange funktioniert nach einem Speicherfehler weiter', async () => {
  const journal = await makeJournal(JSON.stringify({plants:[],scans:[]}));
  await journal.api.initializeJournal(); journal.failNextWrite();
  await assert.rejects(journal.api.createPlant('Fehler'));
  await journal.api.createPlant('Erfolg');
  const saved=JSON.parse(journal.value); assert.deepEqual(saved.plants.map(p => p.name),['Erfolg']);
});

test('zwei simulierte Tabs erhalten gleichzeitige Änderungen mit Web Locks', async () => {
  let value = JSON.stringify({plants:[],scans:[]});
  const tick=() => new Promise(r => setTimeout(r,3));
  const store={getItem:async()=>{const snapshot=value;await tick();return snapshot;},setItem:async(_k,v)=>{await tick();value=v;}};
  let queue=Promise.resolve();
  const locks={request(_name,fn){const run=queue.then(fn);queue=run.catch(()=>{});return run;}};
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  try {
    Object.defineProperty(globalThis,'navigator',{value:{locks},configurable:true});
    const a=await makeJournal(null,false,store), b=await makeJournal(null,false,store);
    await Promise.all([a.api.initializeJournal(),b.api.initializeJournal()]);
    await Promise.all([a.api.createPlant('Tab A'),b.api.createPlant('Tab B')]);
    assert.deepEqual(JSON.parse(value).plants.map(p=>p.name).sort(),['Tab A','Tab B']);
    assert.equal(a.api.hasCrossTabJournalLock(),true);
  } finally {if(descriptor)Object.defineProperty(globalThis,'navigator',descriptor);else delete globalThis.navigator;}
});
test('fehlender Web-Speicher nach Initialisierung wird nicht heimlich neu befüllt', async () => {
  const journal=await makeJournal(JSON.stringify({plants:[],scans:[]}));
  await journal.api.initializeJournal();journal.value=null;
  await assert.rejects(journal.api.createPlant('Neu'));assert.equal(journal.value,null);assert.equal(journal.writes,0);
});

test('beschädigte Rohdaten können unverändert exportiert werden, ohne Schreibzugriff', async () => {
  const journal=await makeJournal('{beschädigt');
  assert.equal(await journal.api.getRawWebJournalForExport(),'{beschädigt');
  assert.equal(journal.value,'{beschädigt'); assert.equal(journal.writes,0);
});
test('Export eines fehlenden Journals initialisiert keine Demodaten', async () => {
  const journal=await makeJournal(null); assert.equal(await journal.api.getRawWebJournalForExport(),null); assert.equal(journal.writes,0);
});
test('fehlende Web-Locks werden erkannt statt als Mehrtab-Schutz ausgegeben', async () => {
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  try {Object.defineProperty(globalThis,'navigator',{value:{},configurable:true});const journal=await makeJournal(JSON.stringify({plants:[],scans:[]}));assert.equal(journal.api.hasCrossTabJournalLock(),false);}
  finally {if(descriptor)Object.defineProperty(globalThis,'navigator',descriptor);else delete globalThis.navigator;}
});
test('simultane Ersteinrichtung schreibt das leere Journal unter gemeinsamem Lock nur einmal', async () => {
  let value=null,writes=0; const tick=()=>new Promise(r=>setTimeout(r,3));
  const store={getItem:async()=>{const snapshot=value;await tick();return snapshot;},setItem:async(_k,v)=>{await tick();value=v;writes++;}};
  let queue=Promise.resolve();const locks={request(_name,fn){const run=queue.then(fn);queue=run.catch(()=>{});return run;}};
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  try {Object.defineProperty(globalThis,'navigator',{value:{locks},configurable:true});const a=await makeJournal(null,false,store),b=await makeJournal(null,false,store);await Promise.all([a.api.initializeJournal(),b.api.initializeJournal()]);assert.equal(writes,1);assert.deepEqual(JSON.parse(value),{plants:[],scans:[]});}
  finally {if(descriptor)Object.defineProperty(globalThis,'navigator',descriptor);else delete globalThis.navigator;}
});

test('bereits vorhandene Demo- und echte Nutzereinträge bleiben unverändert erhalten',async()=>{
  const raw=JSON.stringify({plants:[{id:'old-demo',name:'Alt',isDemo:true}],scans:[{id:'real',plantId:'old-demo',analysis:{mode:'live'},completedActions:[]}]});
  const journal=await makeJournal(raw);await journal.api.initializeJournal();assert.equal(journal.value,raw);assert.equal(journal.writes,0);assert.equal((await journal.api.listPlants())[0].id,'old-demo');
});

test('neue Pflanzenprofile erhalten keine geratenen Wachstums- oder Sortenwerte',async()=>{
  const journal=await makeJournal(JSON.stringify({plants:[],scans:[]}));const plant=await journal.api.createPlant('Pflanze');
  assert.equal(plant.stage,'unknown');assert.equal(plant.strainType,'unknown');
});

test('explizit eingegebene Profilwerte werden gespeichert',async()=>{
  const journal=await makeJournal(JSON.stringify({plants:[],scans:[]}));const plant=await journal.api.createPlant('Pflanze','flower','auto');
  assert.equal(plant.stage,'flower');assert.equal(plant.strainType,'auto');assert.equal(JSON.parse(journal.value).plants[0].strainType,'auto');
});
