import { chromium } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--autoplay-policy=no-user-gesture-required']});
try{
 const page=await browser.newPage();
 await page.addInitScript(()=>{
  window.spokenInputs=[];window.spokenVoices=[];
  const NativeWorker=window.Worker;
  window.Worker=class extends NativeWorker{postMessage(data,...args){if(data.text){window.spokenInputs.push(data.text);window.spokenVoices.push(data.voice);}return super.postMessage(data,...args);}};
 });
 await page.goto(process.env.APP_URL||'http://localhost:4173/');
 await page.waitForFunction(()=>!document.querySelector('#add').disabled,null,{timeout:120000});
 await page.locator('#files').setInputFiles({name:"R' Fischel Schachter - Parshas Vayishlach- Ohr HaChaim - White Friday - 11-26-26.mp3",mimeType:'audio/mpeg',buffer:await readFile('/tmp/audio-compilation-qa/Preparing for Shabbos - Rabbi Shay Schachter.mp3')});
 await page.waitForFunction(()=>!document.querySelector('#merge').disabled);
 assert.equal(await page.locator('.announcement').innerText(),'Rabbi Fischel Schachter. Parshas Vayishlach. Ohr HaChaim. White Friday.');
 await page.getByRole('button',{name:'Preview spoken announcement',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('#processing').hidden,null,{timeout:180000});
 assert.deepEqual(await page.evaluate(()=>window.spokenInputs),['Rabbi Fischel Schachter. Parshas Vayishlach. Ohr HaChaim. White Friday.']);
 assert.deepEqual(await page.evaluate(()=>window.spokenVoices),['am_adam']);
 assert.equal(await page.locator('#notice.error').count(),0,await page.locator('#notice').innerText());
 assert.ok(await page.locator('#player').evaluate(a=>a.duration>0));
 await page.goto(new URL('voice-review.html',process.env.APP_URL||'http://localhost:4173/').href);
 await page.waitForFunction(()=>document.querySelectorAll('#samples audio').length===24);
 await page.locator('#samples audio').first().evaluate(a=>{a.preload='metadata';a.load();});
 await page.waitForFunction(()=>document.querySelector('#samples audio').duration>0);
 console.log('Date excluded from actual synthesis input; preview playable; 24 prepared review samples available.');
}finally{await browser.close();}
