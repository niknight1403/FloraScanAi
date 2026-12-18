// Exercises actual adapter with mocked analysis contracts and fake fetch, without external services.
import { test } from 'node:test';
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { stripTypeScriptTypes } from 'node:module';
import * as policy from '../server/plant-analysis/vision-policy.ts';
import { normalizeProviderBaseUrl } from '../server/plant-analysis/provider-url.ts';
async function adapter() {
  const identity = x => x;
  const modules = {
    'node:crypto': {createHash},
    '@shared/plant-analysis': {applyCutReview:identity,enforceConfidenceGuardrail:identity,enforceCannabisIdentityGuardrail:identity,enforcePlantSexGuardrail:identity,coerceProviderAnalysis:(value)=>({...value,mode:'live'}),PLANT_ANALYSIS_JSON_SCHEMA:undefined,makeSafeFallback:() => ({mode:'safe_fallback'}),PlantAnalysisResponseSchema:{parse:identity}},
    '@shared/plant-analysis-fixture': {getDemoPlantAnalysis:() => ({mode:'fixture'})},
    './vision-policy': {DEFAULT_MODELS:policy.DEFAULT_MODELS},
    './provider-url': {normalizeProviderBaseUrl},
  };
  const src=await readFile(new URL('../server/plant-analysis/vision-adapter.ts',import.meta.url),'utf8');
  const mod=new vm.SourceTextModule(stripTypeScriptTypes(src));
  await mod.link(async name => {const o=modules[name]; if(!o)throw Error(`Unknown import ${name}`); return new vm.SyntheticModule(Object.keys(o),function(){for(const [k,v] of Object.entries(o))this.setExport(k,v);});});
  await mod.evaluate(); return mod.namespace;
}
for (const provider of ['openai','gemini']) test(`${provider}: redirects disabled and key only in header`,async () => {
  const oldFetch=globalThis.fetch;const original={...process.env};const calls=[];
  try {
    process.env.VISION_PROVIDER=provider; process.env[`VISION_${provider.toUpperCase()}_API_KEY`]='fake-test-key'; delete process.env.VISION_BASE_URL;
    globalThis.fetch=async (url,init) => {calls.push({url:String(url),init}); const text=JSON.stringify({plant_identification:'cannabis',plant_identification_confidence:0.9,plant_identification_evidence:['visible'],confidence:0.9,growth_stage_estimate:'veg'}); const data=provider==='gemini'?{candidates:[{content:{parts:[{text}]}}]}:{choices:[{message:{content:text}}]};return new Response(JSON.stringify(data));};
    const result=await (await adapter()).analyzePlantWithVision([{mimeType:'image/jpeg',bytes:Buffer.from([255,216,255])}],{},provider);
    assert.equal(result.mode,'live');assert.equal(calls.length,1);assert.equal(calls[0].init.redirect,'error');assert.ok(!calls[0].url.includes('fake-test-key'));
    const headers=new Headers(calls[0].init.headers);assert.ok((headers.get('authorization')||headers.get('x-goog-api-key')).includes('fake-test-key'));
  } finally {globalThis.fetch=oldFetch;process.env=original;}
});
test('HTTP base URL safely falls back without calling provider',async () => {
  const oldFetch=globalThis.fetch;const original={...process.env};let calls=0;
  try {process.env.VISION_PROVIDER='openai';process.env.VISION_OPENAI_API_KEY='fake-test-key';process.env.VISION_BASE_URL='http://provider.example';globalThis.fetch=async()=>{calls++;throw Error('unexpected')};
    const result=await (await adapter()).analyzePlantWithVision([],{},'openai'); assert.equal(result.mode,'safe_fallback');assert.equal(calls,0);
  } finally {globalThis.fetch=oldFetch;process.env=original;}
});

test('legacy mock request returns safe fallback rather than synthetic findings',async()=>{
  const result=await (await adapter()).analyzePlantWithVision([],{},'mock');assert.equal(result.mode,'safe_fallback');
});
