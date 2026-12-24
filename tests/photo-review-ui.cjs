const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { encode } = require('jpeg-js');
const origin = 'http://127.0.0.1:8080';
const width=96,height=96,data=new Uint8Array(width*height*4);
for (let y=0;y<height;y++) for(let x=0;x<width;x++) data.set(x<48 ? [40,110+((x+y)%2)*70,35,255] : [175,145,30,255], (y*width+x)*4);
const image={name:'local-test.jpg',mimeType:'image/jpeg',buffer:Buffer.from(encode({width,height,data},95).data)};
async function choosePhoto(page,button) {
  const chooser=page.waitForEvent('filechooser');
  await button.click();
  await (await chooser).setFiles(image);
}
async function main(){
  const browser=await chromium.launch({headless:true});
  try {
    for (const viewport of [{width:320,height:640},{width:390,height:844}]) {
      const page=await browser.newPage({viewport});
      const unexpected=[]; const errors=[];
      page.on('pageerror',error=>errors.push(String(error)));
      await page.route('**/*',route=>{
        const request=route.request(), url=new URL(request.url());
        if(url.origin===origin && request.method()==='GET') return route.continue();
        if(url.protocol==='data:'||url.protocol==='blob:') return route.continue();
        unexpected.push(`${request.method()} ${url.origin}${url.pathname}`); return route.abort();
      });
      try {
      await page.goto(origin+'/gallery',{waitUntil:'networkidle'});
      const add=page.getByRole('button',{name:'Fotos hinzufügen'}); await add.waitFor();
      await choosePhoto(page,add);
      await page.getByText('1 Fotos hinzugefügt.',{exact:false}).waitFor();
      await page.getByRole('button',{name:'Foto 1 öffnen'}).click();
      await page.getByRole('button',{name:'Foto lokal prüfen',exact:true}).click();
      await page.getByText(/Bildanteile: Grün \d+% · Gelb \d+% · Braun \d+%/).waitFor();
      await page.getByText('Lokale Bildbeobachtung · kein Upload, keine Diagnose.').waitFor();
      await page.getByRole('button',{name:'Schließen',exact:true}).click();
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'gallery horizontal overflow');
      await page.goto(origin+'/',{waitUntil:'networkidle'});
      await choosePhoto(page,page.getByRole('button',{name:'Galerie öffnen',exact:true}));
      const local=page.getByRole('button',{name:/Fotos lokal prüfen · 1/}); await local.waitFor();
      await local.click();
      await page.getByText('Gesamtpflanze · lokale Bildbeobachtung',{exact:true}).waitFor();
      await page.getByText(/Bildanteile: Grün \d+% · Gelb \d+% · Braun \d+%/).waitFor();
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'scan horizontal overflow');
      // Requests to a configured service may be attempted by unrelated health UI;
      // never allow any remote request and assert no photo-analysis POST occurred.
      assert.equal(unexpected.filter(x=>x.startsWith('POST ')||x.includes('/api/analyze-plant')).length,0,JSON.stringify(unexpected));
      assert.deepEqual(errors,[]);
      console.log('PASS local photo import, gallery and scan observation',viewport);
      } catch (error) {
        console.error('photo-review UI diagnostic', await page.locator('body').innerText().catch(()=>''));
        console.error('visible button labels', await page.getByRole('button').allTextContents().catch(()=>[]));
        console.error('browser exceptions', errors);
        throw error;
      } finally {await page.close();}
    }
  } finally {await browser.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
