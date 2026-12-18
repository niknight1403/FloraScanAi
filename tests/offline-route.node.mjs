// Exercises the real route with fake Express, multipart and adapter; no network or project dependencies.
import { test } from 'node:test';
import { Buffer } from 'node:buffer';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { stripTypeScriptTypes } from 'node:module';
import { resolveVisionPolicy } from '../server/plant-analysis/vision-policy.ts';

async function makeRoute() {
  let registered, adapterCalls = [];
  function multer() { return { array: () => (_req, _res, callback) => { void callback(null); } }; }
  multer.memoryStorage = () => ({});
  multer.MulterError = class extends Error {};
  const modules = {
    multer: { default: multer },
    '@shared/plant-analysis': { CANNABIS_ANALYSIS_PROFILE:'cannabis-review-v1', legacyPlantAnalysisResponse: ({visible_stress:_removed,...payload}) => payload, AnalyzePlantRequestSchema: { safeParse: data => ({ success:true, data }) } },
    './image-mime': { detectImageMime: buffer => buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff ? 'image/jpeg' : undefined },
    './vision-adapter': { analyzePlantWithVision: async (...args) => { adapterCalls.push(args); return {mode:'live',visible_stress:'not_seen'}; } },
    './vision-policy': { resolveVisionPolicy },
  };
  const src = await readFile(new URL('../server/plant-analysis/routes.ts',import.meta.url),'utf8');
  const route = new vm.SourceTextModule(stripTypeScriptTypes(src));
  await route.link(async name => {
    if (!modules[name]) throw Error(`Unknown import: ${name}`);
    const obj = modules[name]; return new vm.SyntheticModule(Object.keys(obj),function(){ for (const [k,v] of Object.entries(obj)) this.setExport(k,v); });
  });
  await route.evaluate();
  route.namespace.registerPlantAnalysisRoutes({post: (_path,...handlers) => {registered=handlers;}});
  async function request(body) {
    return new Promise((resolve,reject) => {
      const timer=setTimeout(() => reject(new Error('response timeout')),1000);
      const req={ip:'test-route',socket:{},body,files:[{mimetype:'image/jpeg',buffer:Buffer.from([0xff,0xd8,0xff,0x00])}]};
      const res={code:200,headers:{},setHeader(k,v){this.headers[k]=v;},status(n){this.code=n;return this;},json(value){clearTimeout(timer);resolve({status:this.code,headers:this.headers,body:value});}};
      registered[0](req,res,()=>registered[1](req,res));
    });
  }
  return {request,adapterCalls};
}

test('route blocks non-allowlisted model before the provider adapter', async () => {
  const previous=process.env.VISION_PROVIDER; process.env.VISION_PROVIDER='openai';
  try { const route=await makeRoute(); const result=await route.request({provider:'openai',model:'expensive'});
    assert.equal(result.status,403); assert.equal(result.body.error,'model_not_allowed'); assert.equal(route.adapterCalls.length,0); assert.equal(result.headers['Cache-Control'],'no-store');
  } finally { if(previous===undefined) delete process.env.VISION_PROVIDER; else process.env.VISION_PROVIDER=previous; }
});
test('route invokes provider only with resolved allowlisted model', async () => {
  const previous=process.env.VISION_PROVIDER; process.env.VISION_PROVIDER='openai';
  try { const route=await makeRoute(); const result=await route.request({provider:'openai',model:'gpt-4o-mini'});
    assert.equal(result.status,200); assert.equal(route.adapterCalls.length,1); assert.equal(route.adapterCalls[0][2],'openai'); assert.equal(route.adapterCalls[0][3],'gpt-4o-mini');
  } finally { if(previous===undefined) delete process.env.VISION_PROVIDER; else process.env.VISION_PROVIDER=previous; }
});

test('route keeps the original response shape unless the new profile is requested', async () => {
  const previous = process.env.VISION_PROVIDER;
  process.env.VISION_PROVIDER = 'openai';
  try {
    const route = await makeRoute();
    const legacy = await route.request({});
    const upgraded = await route.request({analysis_profile:'cannabis-review-v1'});
    assert.deepEqual(legacy.body, {mode:'live'});
    assert.deepEqual(upgraded.body, {mode:'live', visible_stress:'not_seen'});
  } finally { if (previous === undefined) delete process.env.VISION_PROVIDER; else process.env.VISION_PROVIDER = previous; }
});
