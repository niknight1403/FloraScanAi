import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {stripTypeScriptTypes} from 'node:module';
import {normalizeApiEndpoint} from '../lib/api-url.ts';
async function settings(initial = null) {
  let value=initial,writes=0;
  const store={getItem:async()=>value,setItem:async(_k,v)=>{writes++;value=v;}};
  const modules={
    '@react-native-async-storage/async-storage':{default:store},
    './plant-analysis-api':{DEFAULT_ANALYSIS_SETTINGS:{apiEndpoint:'https://example.test',provider:'server',model:''}},
    './api-url':{normalizeApiEndpoint},
  };
  const src=await readFile(new URL('../lib/app-settings.ts',import.meta.url),'utf8');
  const mod=new vm.SourceTextModule(stripTypeScriptTypes(src));
  await mod.link(async name=>{const obj=modules[name];if(!obj)throw Error(`unknown import ${name}`);return new vm.SyntheticModule(Object.keys(obj),function(){for(const [k,v] of Object.entries(obj))this.setExport(k,v)});});
  await mod.evaluate();return {api:mod.namespace,get value(){return value},get writes(){return writes}};
}
test('unsichere API-URL wird nicht gespeichert',async()=>{
  const x=await settings();await assert.rejects(x.api.saveAnalysisSettings({apiEndpoint:'http://example.test',provider:'openai',model:'x'}));assert.equal(x.writes,0);
});
test('Zugangsdaten und Query in API-URL werden nicht gespeichert',async()=>{
  const x=await settings();for(const apiEndpoint of ['https://user:password@example.test','https://example.test?token=secret'])await assert.rejects(x.api.saveAnalysisSettings({apiEndpoint,provider:'server',model:''}));assert.equal(x.writes,0);
});
test('HTTPS-Adresse wird normalisiert gespeichert',async()=>{
  const x=await settings();await x.api.saveAnalysisSettings({apiEndpoint:'https://example.test/',provider:'server',model:''});assert.equal(JSON.parse(x.value).apiEndpoint,'https://example.test');
});

test('alte Mock-Einstellung wird nicht gelöscht, sondern zur Laufzeit auf Serverstandard umgestellt',async()=>{
  const raw=JSON.stringify({apiEndpoint:'https://example.test',provider:'mock',model:'fixture'});const x=await settings(raw);const loaded=await x.api.loadAnalysisSettings();
  assert.equal(loaded.provider,'server');assert.equal(loaded.model,'');assert.equal(x.value,raw);assert.equal(x.writes,0);
});
