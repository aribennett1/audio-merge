import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const out='/tmp/audio-compilation-qa/voice-samples';await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu']});
const page=await browser.newPage();
let saved=0;
page.on('framenavigated',f=>{if(f===page.mainFrame())console.log('NAV',f.url());});
async function saveNew() {
 const links=page.locator('#samples a');
 while(saved<await links.count()) {
  const data=await links.nth(saved).evaluate(async a=>({name:a.download,data:await new Promise(async(resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=reject;reader.readAsDataURL(await(await fetch(a.href)).blob());})}));
  await writeFile(`${out}/${data.name}`,Buffer.from(data.data,'base64'));saved++;console.log('Saved',data.name);
 }
}
const monitor=setInterval(async()=>{console.log(await page.locator('#status').innerText().catch(()=>''));await saveNew().catch(()=>{});},10000);
try{
 await page.goto('http://localhost:4173/voice-review.html');await page.locator('#generate').click();
 await page.waitForFunction(()=>!document.querySelector('#generate').disabled,null,{timeout:900000});
 assert.equal(await page.locator('#samples audio').count(),24,await page.locator('#status').innerText());
 await saveNew();
 console.log(`Saved ${saved} WAV samples to ${out}`);
}finally{clearInterval(monitor);await browser.close();}
