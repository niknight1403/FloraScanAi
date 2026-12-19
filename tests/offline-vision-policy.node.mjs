import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveVisionPolicy } from '../server/plant-analysis/vision-policy.ts';
const decide = (p,m,e={}) => resolveVisionPolicy(p,m,e);
test('legacy mock selection is resolved for safe fallback and ignores model', () => assert.deepEqual(decide('mock','anything'),{allowed:true,provider:'mock',model:undefined}));
test('unconfigured live provider is blocked', () => assert.deepEqual(decide('openai','gpt-4o-mini'),{allowed:false,reason:'provider_not_allowed'}));
test('configured provider default and model accepted', () => {
  assert.deepEqual(decide('openai','gpt-4o-mini',{VISION_PROVIDER:'openai'}),{allowed:true,provider:'openai',model:'gpt-4o-mini'});
  assert.deepEqual(decide(undefined,undefined,{VISION_PROVIDER:'openai',VISION_MODEL:'chosen'}),{allowed:true,provider:'openai',model:'chosen'});
});
test('unapproved provider and model blocked', () => {
  assert.equal(decide('gemini',undefined,{VISION_PROVIDER:'openai'}).allowed,false);
  assert.deepEqual(decide('openai','expensive-model',{VISION_PROVIDER:'openai'}),{allowed:false,reason:'model_not_allowed'});
});
test('explicit provider and per-provider model lists work independently', () => {
  const env={VISION_PROVIDER:'openai',VISION_MODEL:'openai-custom',VISION_ALLOWED_PROVIDERS:'openai, gemini',VISION_ALLOWED_MODELS_GEMINI:'one, two'};
  assert.deepEqual(decide('gemini','two',env),{allowed:true,provider:'gemini',model:'two'});
  assert.equal(decide('gemini','openai-custom',env).allowed,false);
  assert.equal(decide('gemini',undefined,env).allowed,false);
  assert.equal(decide('openai','openai-custom',env).allowed,true);
});
test('extra provider without model list uses its own default', () => assert.deepEqual(decide('gemini',undefined,{VISION_PROVIDER:'openai',VISION_MODEL:'openai-custom',VISION_ALLOWED_PROVIDERS:'openai,gemini'}),{allowed:true,provider:'gemini',model:'gemini-3.5-flash-lite'}));
test('local provider requires explicit server configuration and retains its own model restriction', () => {
  assert.deepEqual(decide('local',undefined,{VISION_PROVIDER:'local'}),{allowed:true,provider:'local',model:'gemma3:4b'});
  assert.equal(decide('local',undefined,{VISION_PROVIDER:'mock'}).allowed,false);
  assert.deepEqual(decide('local','other',{VISION_PROVIDER:'local'}),{allowed:false,reason:'model_not_allowed'});
});
test('invalid server config fails closed even for mock', () => assert.deepEqual(decide('mock',undefined,{VISION_PROVIDER:'unexpected'}),{allowed:false,reason:'invalid_provider_config'}));
test('empty lists do not silently allow any provider or model', () => assert.equal(decide('openai','other',{VISION_PROVIDER:'openai',VISION_ALLOWED_PROVIDERS:' , ',VISION_ALLOWED_MODELS_OPENAI:' , '}).allowed,false));
