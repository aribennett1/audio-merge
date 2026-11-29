// Run against the served production build. Paths are provided explicitly;
// no personal files are discovered or uploaded by this harness.
import { chromium } from '@playwright/test';
import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import os from 'node:os';
const paths=process.argv.slice(2);
if(!paths.length) throw new Error('Usage: node scripts/benchmark.mjs /absolute/recording1.mp3 ...');
const out=process.env.BENCHMARK_OUTPUT || '/tmp/audio-compilation-benchmark'; await mkdir(out,{recursive:true});
const profile=await mkdtemp('/tmp/audio-benchmark-profile-');
const context=await chromium.launchPersistentContext(profile,{acceptDownloads:true,executablePath:process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu']});
const browser=context.browser();
const cdp=await browser.newBrowserCDPSession();let peakAggregateRSS=0;
await context.addInitScript(()=>{window.showSaveFilePicker=undefined;});
const page=await context.newPage(); const stages=[], requests=[]; let peakOPFSBytes=0, peakMainHeap=0, lastStatus='', sampling=false;
page.on('request',r=>requests.push(r.url()));
await page.goto(process.env.BENCHMARK_URL || 'http://localhost:4173/');
await page.locator('#files').setInputFiles(paths);
await page.waitForFunction(()=>!document.querySelector('#merge').disabled,null,{timeout:60000});
const summary=await page.locator('#summary').innerText();
console.log(summary);
page.on('pageerror',error=>{console.log('BROWSER ERROR',error.message);failRun(error);});
const storageBefore=await page.evaluate(()=>navigator.storage.estimate());
const start=Date.now();
let failRun;const failure=new Promise((_,reject)=>{failRun=reject;});
const sample=async()=>{
 if(sampling) return; sampling=true;
 try {
  const data=await page.evaluate(async()=>{
   const root=await navigator.storage.getDirectory(); let bytes=0;
   for await(const [name,handle] of root.entries()) if(name.startsWith('compilation-')&&handle.kind==='file') bytes+=(await handle.getFile()).size;
   return {bytes,heap:performance.memory?.usedJSHeapSize||0,status:document.querySelector('#status').textContent,notice:document.querySelector('#notice').textContent,idle:document.querySelector('#processing').hidden};
  });
  try { const {processInfo}=await cdp.send('SystemInfo.getProcessInfo');const rss=execFileSync('ps',['-o','rss=','-p',processInfo.map(p=>p.id).join(',')],{encoding:'utf8'}).trim().split(/\s+/).reduce((s,n)=>s+Number(n)*1024,0);peakAggregateRSS=Math.max(peakAggregateRSS,rss); } catch {}
  peakOPFSBytes=Math.max(peakOPFSBytes,data.bytes);peakMainHeap=Math.max(peakMainHeap,data.heap);
  if(data.idle && data.notice.startsWith('Export failed')) failRun(new Error(data.notice));
  if(data.status!==lastStatus){lastStatus=data.status;stages.push({seconds:(Date.now()-start)/1000,message:data.status});console.log(stages.at(-1));}
 }catch{}finally{sampling=false;}
};
const interval=setInterval(sample,2000);
try {
 const download=page.waitForEvent('download',{timeout:3600000});
 await page.locator('#merge').click(); await (await Promise.race([download,failure])).saveAs(`${out}/Combined Shiurim.mp3`);
 await page.waitForFunction(()=>document.querySelector('#processing').hidden);
 assert.match(await page.locator('#notice').innerText(),/Download started/);
 const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_format','-show_streams','-of','json',`${out}/Combined Shiurim.mp3`],{encoding:'utf8'}));
 const remaining=await page.evaluate(async()=>Array.fromAsync((await navigator.storage.getDirectory()).keys()));assert.deepEqual(remaining,[],'OPFS cleaned after streaming download');
 const report={profileMode:'isolated regular profile, disk-backed storage',storageBefore,browser:await browser.version(),platform:process.platform,arch:process.arch,summary,sourceCount:paths.length,totalSeconds:(Date.now()-start)/1000,peakOPFSBytes,peakMainThreadHeapBytes:peakMainHeap,hardware:os.cpus()[0]?.model,physicalMemoryBytes:os.totalmem(),peakBrowserAggregateRSSBytes:peakAggregateRSS||null,memoryCaveat:'Aggregate process RSS may count shared pages more than once; two-second samples can miss peaks.',outputSeconds:Number(probe.format.duration),outputBytes:Number(probe.format.size),stages,externalRequests:requests.filter(u=>!u.startsWith(new URL(process.env.BENCHMARK_URL||'http://localhost:4173/').origin)&&!u.startsWith('blob:'))};
 await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}catch(error){console.log('BENCHMARK FAILED',error.message);await writeFile(`${out}/failure.json`,JSON.stringify({error:error.message,stages,peakOPFSBytes,peakAggregateRSS},null,2));throw error;}finally{clearInterval(interval);await context.close();await rm(profile,{recursive:true,force:true});}
