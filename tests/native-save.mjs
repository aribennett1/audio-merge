import { chromium } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu']});
try {
 const page=await browser.newPage();
 await page.addInitScript(()=>{
  window.showSaveFilePicker=()=>{
   if(!navigator.userActivation.isActive) throw new Error('Missing transient activation');
   return Promise.resolve({createWritable:async()=>{
    const root=await navigator.storage.getDirectory();const handle=await root.getFileHandle('test-destination.mp3',{create:true});return handle.createWritable();
   }});
  };
 });
 await page.goto('http://localhost:4173/');
 await page.waitForFunction(()=>!document.querySelector('#add').disabled,null,{timeout:120000});
 await page.locator('#files').setInputFiles('/tmp/audio-compilation-qa/Weekly Mussar Vaad - Part 4.m4a');
 await page.waitForFunction(()=>!document.querySelector('#merge').disabled);
 await page.locator('#merge').click();
 await page.waitForFunction(()=>document.querySelector('#processing').hidden,null,{timeout:180000});
 assert.match(await page.locator('#notice').innerText(),/^Saved Combined/);
 const result=await page.evaluate(async()=>{
  const root=await navigator.storage.getDirectory();const files=await Array.fromAsync(root.keys());
  const file=await(await root.getFileHandle('test-destination.mp3')).getFile();
  const data=await new Promise(resolve=>{const r=new FileReader();r.onload=()=>resolve(r.result.split(',')[1]);r.readAsDataURL(file);});
  await root.removeEntry('test-destination.mp3');return{files,data};
 });
 assert.deepEqual(result.files,['test-destination.mp3']);
 await writeFile('/tmp/audio-compilation-qa/native-save.mp3',Buffer.from(result.data,'base64'));
 const info=JSON.parse(execFileSync('ffprobe',['-v','error','-show_format','-of','json','/tmp/audio-compilation-qa/native-save.mp3'],{encoding:'utf8'}));
 assert.ok(Number(info.format.duration)>5);
 console.log('Native save branch passed with a local OPFS writable test double and preserved user activation.');
}finally{await browser.close();}
