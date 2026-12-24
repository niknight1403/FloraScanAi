import { test } from 'node:test';
import assert from 'node:assert/strict';
import { observePhoto, isLocalPhotoUri } from '../lib/photo-observation.ts';

function frame(colors, width=32, height=32) {
  const data = new Uint8Array(width*height*4);
  for(let i=0;i<width*height;i++) data.set([...colors[i%colors.length],255],i*4);
  return {width,height,data};
}

test('measures actually visible image colors and does not invent plant health or cause', () => {
  const r=observePhoto(frame([[45,160,40],[170,145,20],[120,75,35],[100,100,100]]));
  assert.equal(r.quality,'usable');
  assert.equal(r.greenPercent,25); assert.equal(r.yellowPercent,25); assert.equal(r.brownPercent,25);
  assert.ok(r.findings.some(x=>x.includes('Ursache ist aus dem Foto nicht feststellbar')));
  assert.equal('health_score' in r,false);
});
test('dark, bright, flat, neutral and malformed photos do not get color claims', () => {
  for(const [sample,expected] of [[frame([[10,10,10]]),'dark'],[frame([[250,250,250]]),'bright'],[frame([[40,150,40]]),'low_detail'],[frame([[90,90,90],[170,170,170]]),'insufficient_color'],[{width:400,height:400,data:new Uint8Array()},'invalid']]) {
    const r=observePhoto(sample); assert.equal(r.quality,expected); assert.equal(r.greenPercent,null); assert.equal(r.yellowPercent,null); assert.equal(r.brownPercent,null);
    assert.ok(r.nextSteps.length);
  }
});
test('clear mixed green image does not invent yellow or brown signs', () => {
  const r=observePhoto(frame([[50,120,40],[40,180,30],[160,160,160],[100,100,100]]));
  assert.equal(r.quality,'usable'); assert.equal(r.greenPercent,50); assert.equal(r.yellowPercent,0); assert.equal(r.brownPercent,0);
});
test('only local photo URI schemes accepted; no HTTP fallback', () => {
  for(const uri of ['file:///tmp/a.jpg','content://media/1','blob:http://localhost/a','data:image/jpeg;base64,abc']) assert.equal(isLocalPhotoUri(uri),true);
  for(const uri of ['https://remote/a.jpg','http://localhost/a.jpg','ftp://a','data:text/html;base64,a','']) assert.equal(isLocalPhotoUri(uri),false);
});
