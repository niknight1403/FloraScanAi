import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { stripTypeScriptTypes } from 'node:module';

test('analysis client passes one signal to image conversion and API, including response parsing', async () => {
  const originalFetch=globalThis.fetch; const signal=new AbortController().signal; let timeoutMs; const calls=[];
  try {
    globalThis.fetch=async (url,options) => { calls.push({url:String(url),options}); return String(url).startsWith('data:') ? new Response(new Blob(['jpeg'],{type:'image/jpeg'})) : new Response(JSON.stringify({mode:'live'})); };
    const modules={
      'expo-constants':{default:{expoConfig:{extra:{}}}},
      'react-native':{Platform:{OS:'android'}},
      '@shared/plant-analysis-fixture':{getDemoPlantAnalysis:()=>({mode:'fixture'})},
      '@shared/plant-analysis':{CANNABIS_ANALYSIS_PROFILE:'cannabis-review-v1',applyCutReview:value=>value,PlantAnalysisResponseSchema:{parse:value=>value},makeSafeFallback:()=>({mode:'safe_fallback'})},
      './api-url':{normalizeApiEndpoint:value=>value},
      './request-timeout':{withRequestTimeout:async (fn,ms)=>{timeoutMs=ms;return fn(signal);}},
    };
    const src=await readFile(new URL('../lib/plant-analysis-api.ts',import.meta.url),'utf8');
    const mod=new vm.SourceTextModule(stripTypeScriptTypes(src));
    await mod.link(async name=>{const obj=modules[name];if(!obj)throw Error(`unknown import ${name}`);return new vm.SyntheticModule(Object.keys(obj),function(){for(const [k,v] of Object.entries(obj))this.setExport(k,v)});});
    await mod.evaluate();
    const result=await mod.namespace.requestPlantAnalysis([{angle:'leaf',label:'Blatt',uri:'data:image/jpeg;base64,eA=='}],{}, {apiEndpoint:'https://example.test',provider:'openai',model:'gpt-4o-mini'});
    assert.equal(result.mode,'live');assert.equal(timeoutMs,150000);assert.equal(calls.length,2);assert.equal(calls[0].options.signal,signal);assert.equal(calls[1].options.signal,signal);
  } finally {globalThis.fetch=originalFetch;}
});

test('legacy server fixture is rejected instead of shown as a real scan', async () => {
  const originalFetch=globalThis.fetch; let calls=0; const signal=new AbortController().signal;
  try {
    globalThis.fetch=async()=>{calls++;return new Response(JSON.stringify({mode:'fixture'}));};
    const modules={
      'expo-constants':{default:{expoConfig:{extra:{}}}},
      'react-native':{Platform:{OS:'android'}},
      '@shared/plant-analysis':{CANNABIS_ANALYSIS_PROFILE:'cannabis-review-v1',applyCutReview:value=>value,PlantAnalysisResponseSchema:{parse:value=>value},makeSafeFallback:()=>({mode:'safe_fallback'})},
      './api-url':{normalizeApiEndpoint:value=>value},
      './request-timeout':{withRequestTimeout:async fn=>fn(signal)}
    };
    const src=await readFile(new URL('../lib/plant-analysis-api.ts',import.meta.url),'utf8');const mod=new vm.SourceTextModule(stripTypeScriptTypes(src));
    await mod.link(async name=>{const obj=modules[name];if(!obj)throw Error(`unknown import ${name}`);return new vm.SyntheticModule(Object.keys(obj),function(){for(const [k,v] of Object.entries(obj))this.setExport(k,v)});});
    await mod.evaluate();
    const result=await mod.namespace.requestPlantAnalysis([],{}, {apiEndpoint:'https://example.test',provider:'server',model:''});
    assert.equal(result.mode,'safe_fallback');assert.equal(calls,1);
  } finally {globalThis.fetch=originalFetch;}
});
test('server default does not invent provider or model parameters', async () => {
  const originalFetch=globalThis.fetch;const signal=new AbortController().signal;let sent;
  try {
    globalThis.fetch=async (_url,options)=>{sent=options.body;return new Response(JSON.stringify({mode:'live'}));};
    const modules={
      'expo-constants':{default:{expoConfig:{extra:{}}}},
      'react-native':{Platform:{OS:'android'}},
      '@shared/plant-analysis':{CANNABIS_ANALYSIS_PROFILE:'cannabis-review-v1',applyCutReview:value=>value,PlantAnalysisResponseSchema:{parse:value=>value},makeSafeFallback:()=>({mode:'safe_fallback'})},
      './api-url':{normalizeApiEndpoint:value=>value},
      './request-timeout':{withRequestTimeout:async fn=>fn(signal)},
    };
    const src=await readFile(new URL('../lib/plant-analysis-api.ts',import.meta.url),'utf8');const mod=new vm.SourceTextModule(stripTypeScriptTypes(src));
    await mod.link(async name=>{const obj=modules[name];if(!obj)throw Error(`unknown import ${name}`);return new vm.SyntheticModule(Object.keys(obj),function(){for(const [k,v] of Object.entries(obj))this.setExport(k,v)});});
    await mod.evaluate();await mod.namespace.requestPlantAnalysis([],{}, {apiEndpoint:'https://example.test',provider:'server',model:''});
    assert.equal(sent.get('provider'),null);assert.equal(sent.get('model'),null);assert.equal(sent.get('analysis_profile'),'cannabis-review-v1');
  } finally {globalThis.fetch=originalFetch;}
});
