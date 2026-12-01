import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const appURL=new URL(process.env.APP_URL || 'http://localhost:4173/');
const out = '/tmp/audio-compilation-qa'; await mkdir(out, { recursive: true });
for (const [name, hz, codec] of [['Preparing for Shabbos - Rabbi Shay Schachter.mp3',440,'libmp3lame'],['Weekly Mussar Vaad - Part 4.m4a',880,'aac']]) {
 execFileSync('ffmpeg',['-y','-v','error','-f','lavfi','-i',`sine=frequency=${hz}:sample_rate=44100`,'-t','2','-c:a',codec,`${out}/${name}`]);
}
const browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless:true, args:[...(process.env.FORCE_WASM ? ['--disable-gpu'] : []),'--autoplay-policy=no-user-gesture-required']});
const context = await browser.newContext({acceptDownloads:true});
await context.addInitScript(() => { window.showSaveFilePicker = undefined; window.showDirectoryPicker = undefined; });
const page = await context.newPage();
const monitor=setInterval(async()=>{ console.log('STATUS',await page.locator('#status').innerText().catch(()=>'')); },10000); const errors = [], requests = [], started = Date.now();
page.on('pageerror', e => errors.push(e.message));
page.on('request', r => requests.push({ url:r.url(), method:r.method() }));
page.on('console', m => { if(m.type()==='error') console.log('BROWSER:',m.text().slice(0,400)); });
try {
 await page.goto(appURL.href);
 await page.waitForFunction(() => !!document.querySelector('#add'));
 await page.screenshot({path:`${out}/empty.png`,fullPage:true});
 await page.waitForFunction(()=>!document.querySelector('#add').disabled,null,{timeout:120000});
 await page.locator('#files').setInputFiles([`${out}/Preparing for Shabbos - Rabbi Shay Schachter.mp3`,`${out}/Weekly Mussar Vaad - Part 4.m4a`]);
 await page.waitForFunction(() => !document.querySelector('#merge').disabled);
 assert.match(await page.locator('#summary').innerText(),/2 recordings/);
 await page.locator('.handle').first().focus(); await page.keyboard.press('ArrowDown');
 assert.match(await page.locator('.filename').first().innerText(), /Weekly Mussar/);
 await page.screenshot({path:`${out}/queue.png`,fullPage:true});
 await page.evaluate(()=>{const data=new DataTransfer();data.items.add(new File(['x'],'unsupported.txt'));document.querySelector('#queue').dispatchEvent(new DragEvent('drop',{bubbles:true,dataTransfer:data}));});
 assert.match(await page.locator('#notice').innerText(),/unsupported/);
 assert.equal(await page.locator('.row').count(),2);
 await page.locator('.handle').first().dragTo(page.locator('.row').last());
 assert.match(await page.locator('.filename').first().innerText(),/Preparing for Shabbos/);
 await page.locator('.handle').first().focus();await page.keyboard.press('ArrowDown');
 await page.getByRole('button',{name:'Preview spoken announcement',exact:true}).first().click();
 await page.waitForFunction(() => !document.querySelector('#processing').hidden);
 await page.waitForFunction(() => document.querySelector('#processing').hidden, null, {timeout:300000});
 assert.equal(await page.locator('#notice.error').count(),0,await page.locator('#notice').innerText());
 assert.equal(await page.locator('#player').evaluate(a=>a.duration>0),true);
 const previewDuration = await page.locator('#player').evaluate(a=>a.duration);
 console.log('Preview duration',previewDuration,'elapsed',Date.now()-started);
 const downloadPromise = page.waitForEvent('download',{timeout:300000});
 await page.locator('#merge').click();
 const download = await downloadPromise;
 await download.saveAs(`${out}/Combined Shiurim.mp3`);
 await page.waitForFunction(() => document.querySelector('#processing').hidden);
 assert.match(await page.locator('#notice').innerText(),/sent to browser downloads/); console.log('Initial export verified');
 assert.equal(await page.locator('.row').count(),2);
 const info = JSON.parse(execFileSync('ffprobe',['-v','error','-show_format','-show_streams','-of','json',`${out}/Combined Shiurim.mp3`],{encoding:'utf8'}));
 assert.equal(info.streams[0].codec_name,'mp3'); assert.equal(info.streams[0].sample_rate,'44100'); assert.equal(info.streams[0].channels,2);
 assert.ok(Number(info.format.duration) > previewDuration+4);
 assert.ok(Number(info.format.duration)<60);
 // Decode the actual output, then locate source tones using narrowband DFT.
 execFileSync('ffmpeg',['-y','-v','error','-i',`${out}/Combined Shiurim.mp3`,'-ar','8000','-ac','1','-f','f32le',`${out}/decoded.raw`]);
 const raw=await readFile(`${out}/decoded.raw`); const samples=new Float32Array(raw.buffer,raw.byteOffset,raw.byteLength/4);
 const toneStarts={};
 for(let off=0;off+4000<samples.length;off+=800){
  for(const hz of [440,880]){
   let re=0,im=0;for(let j=0;j<4000;j++){re+=samples[off+j]*Math.cos(2*Math.PI*hz*j/8000);im+=samples[off+j]*Math.sin(2*Math.PI*hz*j/8000);}
   if(Math.hypot(re,im)/4000>0.025 && !toneStarts[hz]) toneStarts[hz]=off/8000;
  }
 }
 assert.ok(toneStarts[880]>1,'First source follows an announcement');
 assert.ok(toneStarts[440]>toneStarts[880]+3,'Second recording follows its own introduction in reordered queue');
 const external=requests.filter(r=>!r.url.startsWith(appURL.href)&&!r.url.startsWith('blob:'));
 assert.deepEqual(external,[],'Only same-origin static asset requests'); assert.ok(requests.every(r=>r.method==='GET'));
 assert.deepEqual(errors,[]);
 const opfs = await page.evaluate(async()=>{const r=await navigator.storage.getDirectory();return Array.fromAsync(r.keys());});
 assert.deepEqual(opfs,[],'Temporary OPFS files removed');
 console.log('Order, privacy and cleanup verified');
 // Cancellation and retry use the unchanged queue.
 await page.locator('#merge').click(); await page.locator('#cancel').click();
 await page.waitForFunction(()=>document.querySelector('#processing').hidden);
 assert.match(await page.locator('#notice').innerText(),/cancelled/); assert.equal(await page.locator('.row').count(),2);
 console.log('Cancellation verified');
 // Two independently assigned queues produce distinct, playable outputs.
 await page.locator('.recording-select').nth(1).check();
 await page.locator('#new-group').click();
 assert.equal(await page.locator('.group-select').nth(1).inputValue(),'2');
 assert.equal(await page.locator('.recording-select:checked').count(),0);
 assert.equal(await page.locator('.group-card').count(),2);
 assert.match(await page.locator('.group-card').nth(0).innerText(),/1 recordings/);
 const batchDownloads = [];
 const collectDownload = download => batchDownloads.push(download);
 page.on('download', collectDownload);
 await page.locator('#merge').click();
 await page.waitForFunction(()=>document.querySelector('#processing').hidden,null,{timeout:300000});
 page.off('download', collectDownload);
 assert.equal(batchDownloads.length,2,await page.locator('#notice').innerText());
 assert.deepEqual(batchDownloads.map(d=>d.suggestedFilename()),['Combined Shiurim 1.mp3','Combined Shiurim 2.mp3']);
 for (let i=0;i<batchDownloads.length;i++) {
  const filename = `${out}/batch-${i}.mp3`; await batchDownloads[i].saveAs(filename);
  const metadata = JSON.parse(execFileSync('ffprobe',['-v','error','-show_format','-of','json',filename],{encoding:'utf8'}));
  assert.ok(Number(metadata.format.duration)>3);
 }
 assert.deepEqual(await page.evaluate(async()=>Array.fromAsync((await navigator.storage.getDirectory()).keys())),[]);
 await page.locator('#auto-group').click();
 assert.equal(await page.locator('.group-card').count(),1);
 assert.equal(await page.locator('.row').count(),2);
 console.log('Multiple output downloads, durations, auto-group and cleanup verified');

 // Offline use after assets have been cached.
 await context.setOffline(true);
 const offlineDownload=page.waitForEvent('download',{timeout:300000}); await page.locator('#merge').click();
 await (await offlineDownload).saveAs(`${out}/offline.mp3`);
 await page.waitForFunction(()=>document.querySelector('#processing').hidden);
 console.log('Offline export verified');
 await page.reload();
 await page.waitForFunction(()=>document.querySelector('#add')&&!document.querySelector('#add').disabled);
 assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()),'#101315');
 assert.equal(await page.locator('#count').innerText(),'0');
 await context.setOffline(false);
 await page.locator('#files').setInputFiles({name:'Broken recording.mp3',mimeType:'audio/mpeg',buffer:Buffer.from('corrupt audio bytes')});
 await page.waitForFunction(()=>document.querySelector('.duration').textContent === 'Unknown duration');
 assert.equal(await page.locator('#merge').isDisabled(),true);
 assert.match(await page.locator('#groups').innerText(),/unavailable/);
 assert.equal(await page.locator('.row').count(),1);
 assert.deepEqual(await page.evaluate(async()=>Array.fromAsync((await navigator.storage.getDirectory()).keys())),[]);
 await page.locator('#clear').click();
 if(process.env.VOICE_SAMPLES) {
  await page.goto(new URL('voice-review.html',appURL).href);
  await page.locator('#generate').click();
  await page.waitForFunction(()=>!document.querySelector('#generate').disabled,null,{timeout:300000});
  assert.equal(await page.locator('#samples audio').count(),24,await page.locator('#status').innerText());
  const samples=await page.locator('#samples a').evaluateAll(async links => Promise.all(links.map(async a=>({name:a.download,data:Array.from(new Uint8Array(await (await fetch(a.href)).arrayBuffer()))}))));
  await mkdir(`${out}/voice-samples`,{recursive:true});
  for(const sample of samples) await writeFile(`${out}/voice-samples/${sample.name}`,Buffer.from(sample.data));
 }
 const report={browser:await browser.version(),elapsedSeconds:(Date.now()-started)/1000,previewDuration,outputDuration:Number(info.format.duration),bytes:Number(info.format.size),toneStarts,networkRequests:requests.length,externalRequests:external,errors,offlineExport:true};
 await writeFile(`${out}/report.json`,JSON.stringify(report,null,2)); console.log(JSON.stringify(report,null,2));
} catch(error) { await page.screenshot({path:`${out}/failure.png`,fullPage:true}).catch(()=>{}); console.log('NOTICE',await page.locator('#notice').innerText()); throw error; } finally { clearInterval(monitor); await browser.close(); }
