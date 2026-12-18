import { test } from 'node:test';
import assert from 'node:assert/strict';
import { legacyStorageProxyEnabled } from '../server/_core/legacy-feature-policy.ts';
test('legacy storage proxy is disabled without explicit opt-in', () => {
  for (const value of [undefined,'','false','TRUE','1','yes']) assert.equal(legacyStorageProxyEnabled({ENABLE_LEGACY_STORAGE_PROXY:value}),false);
  assert.equal(legacyStorageProxyEnabled({ENABLE_LEGACY_STORAGE_PROXY:'true'}),true);
});
