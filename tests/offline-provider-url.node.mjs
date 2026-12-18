import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeProviderBaseUrl } from '../server/plant-analysis/provider-url.ts';
test('accepts trusted-format HTTPS paths', () => assert.equal(normalizeProviderBaseUrl('https://provider.example/v1/'),'https://provider.example/v1'));
test('rejects HTTP, embedded credentials, query and fragment', () => {
  for (const value of ['http://provider.example/v1','https://user:pw@provider.example','https://provider.example/?key=x','https://provider.example/#x','file:///tmp/x','not a url']) assert.throws(() => normalizeProviderBaseUrl(value));
});
