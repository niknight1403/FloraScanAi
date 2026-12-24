import { decode } from "jpeg-js";
import { observePhoto } from "./photo-observation";

export function jpegBytes(base64: string, maxLength = 64_000) {
  if (!base64 || base64.length > maxLength || base64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
    throw new Error("Ungültiges Vorschaubild");
  }
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  const bytes = new Uint8Array(base64.length / 4 * 3 - padding);
  for (let i = 0, p = 0; i < base64.length; i += 4) {
    const n = (alphabet.indexOf(base64[i]) << 18) | (alphabet.indexOf(base64[i + 1]) << 12)
      | (Math.max(0, alphabet.indexOf(base64[i + 2])) << 6) | Math.max(0, alphabet.indexOf(base64[i + 3]));
    bytes[p++] = n >>> 16;
    if (p < bytes.length) bytes[p++] = n >>> 8;
    if (p < bytes.length) bytes[p++] = n;
  }
  return bytes;
}

/** Decode a bounded stored JPEG and sample a small preview without writing a file. */
export function decodeLocalJpegObservation(base64: string) {
  const {width, height, data} = decode(jpegBytes(base64, 85_000), {useTArray: true, tolerantDecoding: false, maxResolutionInMP: 1, maxMemoryUsageInMB: 32});
  if (width < 8 || height < 8 || width > 2048 || height > 2048 || width * height > 1_000_000) throw new Error("Ungültige Bildgröße");
  const scale = Math.min(1,112/Math.max(width,height));
  const w=Math.max(1,Math.round(width*scale)), h=Math.max(1,Math.round(height*scale));
  const preview=new Uint8Array(w*h*4);
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
    const source=(Math.min(height-1,Math.floor((y+0.5)*height/h))*width+Math.min(width-1,Math.floor((x+0.5)*width/w)))*4;
    preview.set(data.subarray(source,source+4),(y*w+x)*4);
  }
  return observePhoto({width:w,height:h,data:preview});
}
