import { chromium } from '@playwright/test';
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=path.resolve('dist');
const server=createServer(async(req,res)=>{
 try {
  const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  const file=path.resolve(root,'.'+(name==='/'?'/index.html':name));
  if(!file.startsWith(root+path.sep)) throw new Error('Invalid path');
  const info=await stat(file);if(!info.isFile())throw new Error('Not a file');
  res.setHeader('Content-Type',({'html':'text/html','js':'text/javascript','mjs':'text/javascript','css':'text/css','wasm':'application/wasm','json':'application/json','svg':'image/svg+xml'})[file.split('.').pop()]||'application/octet-stream');
  res.setHeader('Content-Length',info.size);createReadStream(file).pipe(res);
 }catch{res.statusCode=404;res.end('Not found');}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
try{
 const page=await browser.newPage();let navigations=0;page.on('framenavigated',f=>{if(f===page.mainFrame())navigations++;});
 await page.goto(`http://localhost:${server.address().port}/`);
 await page.waitForFunction(()=>!document.querySelector('#add').disabled,null,{timeout:120000});
 assert.equal(await page.evaluate(()=>crossOriginIsolated),true);
 assert.equal(navigations,2,'One controlled reload before files can be added');
 await page.locator('#files').setInputFiles('/tmp/audio-compilation-qa/Weekly Mussar Vaad - Part 4.m4a');
 await page.waitForFunction(()=>!document.querySelector('#merge').disabled);
 assert.equal(await page.locator('.row').count(),1);
 assert.equal(navigations,2,'No reload after queue insertion');
 console.log('Plain static host enables isolation before file loading; queue survives setup.');
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
