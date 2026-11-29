import { chromium } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
try {
 const page=await browser.newPage();page.on('pageerror',console.log);
 await page.goto('http://localhost:4173/');
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await page.evaluate(async()=>{
  const root=await navigator.storage.getDirectory();const h=await root.getFileHandle('compilation-123.mp3',{create:true});const w=await h.createWritable();
  await w.write(new Uint8Array(32*1024*1024).fill(42));await w.close();
 });
 const downloadPromise=page.waitForEvent('download');
 await page.evaluate(()=>{const a=document.createElement('a');a.href='./__download__/compilation-123.mp3';a.click();});
 const download=await downloadPromise;await download.saveAs('/tmp/audio-download-check.bin');
 const bytes=await readFile('/tmp/audio-download-check.bin');assert.equal(bytes.length,32*1024*1024);assert.ok(bytes.every(b=>b===42));
 assert.deepEqual(await page.evaluate(async()=>Array.fromAsync((await navigator.storage.getDirectory()).keys())),[]);
 console.log('32 MiB streaming download and cleanup passed.');
}finally{await browser.close();}
