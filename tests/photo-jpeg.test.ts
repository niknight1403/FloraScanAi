import { describe, expect, it } from "vitest";
import { encode } from "jpeg-js";
import { decodeLocalJpegObservation } from "../lib/photo-jpeg";

describe("actual JPEG bytes", () => {
  it("decodes and samples a real compressed image, not fixture metadata", () => {
    const width=64,height=64,data=new Uint8Array(width*height*4);
    for (let y=0;y<height;y++) for(let x=0;x<width;x++) data.set(x<32 ? [40,130+((x+y)%2)*50,40,255] : [170,145,30,255], (y*width+x)*4);
    const base64=Buffer.from(encode({width,height,data},95).data).toString('base64');
    const r=decodeLocalJpegObservation(base64);
    expect(r.quality).toBe('usable');
    expect(r.greenPercent).toBeGreaterThan(35);
    expect(r.yellowPercent).toBeGreaterThan(35);
  });
  it("rejects malformed or oversized JPEG data", () => {
    expect(()=>decodeLocalJpegObservation('AAAA')).toThrow();
    expect(()=>decodeLocalJpegObservation('A'.repeat(85004))).toThrow();
  });
});
