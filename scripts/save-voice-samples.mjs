import { readdir, mkdir, copyFile, writeFile } from 'node:fs/promises';
import { filenameToAnnouncement } from '../src/filename-parser.js';
const source=process.argv[2]||'/tmp/audio-compilation-qa/voice-samples';
const manifest=[];
for(const voice of ['am_michael','am_adam','af_heart']) {
 const names=(await readdir(source)).filter(n=>n.startsWith(voice+'-')&&n.endsWith('.wav')).sort();
 if(names.length!==8) throw new Error(`Expected 8 samples for ${voice}, got ${names.length}`);
 await mkdir(`public/review-samples/${voice}`,{recursive:true});
 for(let i=0;i<names.length;i++) {
  const file=`${voice}/${i+1}.wav`;await copyFile(`${source}/${names[i]}`,`public/review-samples/${file}`);
  manifest.push({voice,text:filenameToAnnouncement(names[i].slice(voice.length+1).replace(/\.wav$/,'.mp3')),file});
 }
}
await writeFile('public/review-samples/manifest.json',JSON.stringify(manifest,null,2));
