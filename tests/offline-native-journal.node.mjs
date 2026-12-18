import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {stripTypeScriptTypes} from 'node:module';
test('native journal initializes schema without inserting example plants or scans',async()=>{
  let schemas=0,inserts=0;
  const database={execAsync:async()=>{schemas++},runAsync:async()=>{inserts++},getFirstAsync:async()=>({count:0})};
  const modules={
    '@react-native-async-storage/async-storage':{default:{}},
    'react-native':{Platform:{OS:'android'}},
    'expo-sqlite':{openDatabaseAsync:async()=>database},
    '@shared/plant-analysis':{makeSafeFallback:()=>({mode:'safe_fallback'}),normalizeStoredPlantAnalysis:x=>x},
  };
  const src=await readFile(new URL('../lib/journal-store.ts',import.meta.url),'utf8');const mod=new vm.SourceTextModule(stripTypeScriptTypes(src));
  await mod.link(async name=>{const obj=modules[name];if(!obj)throw Error(`unknown import ${name}`);return new vm.SyntheticModule(Object.keys(obj),function(){for(const [k,v] of Object.entries(obj))this.setExport(k,v)});});
  await mod.evaluate();await mod.namespace.initializeJournal();assert.equal(schemas,1);assert.equal(inserts,0);
});
