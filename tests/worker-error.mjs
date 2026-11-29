import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
try {
 const page=await browser.newPage();
 await page.addInitScript(()=>{const NativeWorker=window.Worker;window.qaWorkers=[];window.Worker=class extends NativeWorker{constructor(...args){super(...args);window.qaWorkers.push(this);}};});
 await page.goto('http://localhost:4173/');
 const message=await page.evaluate(async()=>{
  await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='./ffmpeg/ffmpeg.js';s.onload=resolve;s.onerror=reject;document.head.append(s);});
  const ff=new window.FFmpegWASM.FFmpeg();const loading=ff.load({coreURL:new URL('./ffmpeg/ffmpeg-core.js',location.href).href,wasmURL:new URL('./ffmpeg/ffmpeg-core.wasm',location.href).href}).catch(error=>error.message);
  window.qaWorkers.at(-1).dispatchEvent(new ErrorEvent('error',{message:'Simulated worker crash'}));
  return await loading;
 });
 assert.equal(message,'Simulated worker crash');
 console.log('FFmpeg worker error rejects pending work instead of hanging.');
}finally{await browser.close();}
