import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {stripTypeScriptTypes} from 'node:module';
test('native journal retries a failed open and shares initialization without inserting examples',async()=>{
  let opens=0,schemas=0,inserts=0;
  const database={execAsync:async()=>{schemas++},runAsync:async()=>{inserts++},getFirstAsync:async()=>({count:0})};
  const modules={
    '@react-native-async-storage/async-storage':{default:{}},
    'react-native':{Platform:{OS:'android'}},
    'expo-sqlite':{openDatabaseAsync:async()=>{
      if (++opens === 1) throw Error("database unavailable");
      return database;
    }},
    '@shared/plant-analysis':{makeSafeFallback:()=>({mode:'safe_fallback'}),normalizeStoredPlantAnalysis:x=>x},
  };
  const src=await readFile(new URL('../lib/journal-store.ts',import.meta.url),'utf8');const mod=new vm.SourceTextModule(stripTypeScriptTypes(src));
  await mod.link(async name=>{const obj=modules[name];if(!obj)throw Error(`unknown import ${name}`);return new vm.SyntheticModule(Object.keys(obj),function(){for(const [k,v] of Object.entries(obj))this.setExport(k,v)});});
  await mod.evaluate();
  const init=mod.namespace.initializeJournal;
  await assert.rejects(init(), /database unavailable/);
  await Promise.all([init(),init()]);
  await init();
  assert.equal(opens,2);
  assert.equal(schemas,1);assert.equal(inserts,0);
});
