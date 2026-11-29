import { execFileSync } from 'node:child_process';
import { mkdir, copyFile } from 'node:fs/promises';
const [source, scenario='small', dir='/tmp/audio-benchmark-inputs']=process.argv.slice(2);
const configs={small:{count:3,seconds:600},typical:{count:10,seconds:1800},large:{count:25,seconds:2160}};
if(!source||!configs[scenario]) throw new Error('Usage: node scripts/create-benchmark-fixtures.mjs source-audio small|typical|large [output-directory]');
const {count,seconds}=configs[scenario];await mkdir(dir,{recursive:true});
const first=`${dir}/Mussar - Part 1.mp3`;
// Speech loop is a synthetic stress fixture, not a natural shiur benchmark.
execFileSync('ffmpeg',['-y','-v','error','-stream_loop','-1','-i',source,'-t',String(seconds),'-ar','44100','-ac','2','-c:a','libmp3lame','-b:a','128k',first]);
const files=[first];for(let i=2;i<=count;i++){const file=`${dir}/Mussar - Part ${i}.mp3`;await copyFile(first,file);files.push(file);}
console.log(JSON.stringify({scenario,count,durationSeconds:count*seconds,kind:'synthetic repeated speech',files},null,2));
