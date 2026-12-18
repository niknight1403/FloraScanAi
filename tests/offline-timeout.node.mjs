import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withRequestTimeout } from '../lib/request-timeout.ts';
test('returns a completed result', async () => assert.equal(await withRequestTimeout(async () => 'ok', 100), 'ok'));
test('aborts and rejects when a request hangs', async () => {
  let receivedSignal;
  await assert.rejects(withRequestTimeout(signal => {receivedSignal=signal; return new Promise(() => {});}, 15), /request_timeout/);
  assert.equal(receivedSignal.aborted,true);
});
test('propagates an immediate operation error', async () => assert.rejects(withRequestTimeout(async () => {throw Error('offline')}, 100), /offline/));
test('does not abort after an early success', async () => {
  let signal; await withRequestTimeout(async s => {signal=s; return 'done'}, 10); await new Promise(r => setTimeout(r,20)); assert.equal(signal.aborted,false);
});
