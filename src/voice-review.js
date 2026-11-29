import { SpeechClient } from './tts-client.js';
import { filenameToAnnouncement } from './filename-parser.js';
const corpus = [
 'Rabbi Reuven Feinstein - Shnayim Yomi Event - 2026-10-13.mp3',
 'Rabbi Joey Habor - Emunah and Bitachon.mp3',
 "R' Shay Schachter - Preparing for Shabbos.mp3",
 'Rabbi Pinchas Bonder - Kiddush Levana, last 25 minutes.mp3',
 'Parshat Toldot - Mishnah Berurah and Chofetz Chaim.mp3',
 "Shnayim Mikra V'Echad Targum - Shehecheyanu - Tefillas Haderech.mp3",
 'Yom Tov - Chanukah - Pesach - Sukkos - Shavuos - Rosh Chodesh.mp3',
 'Gemara - Halacha - Hilchos - Mussar - Hashkafa - Shiur - Parsha - Brachos - Mitzvos - Tefillah - Davening.mp3',
];
const client = new SpeechClient(), urls = [], sections = new Map();
const status = document.getElementById('status'), generate = document.getElementById('generate');
function addSample(voice, text, url, downloadName) {
 let section = sections.get(voice);
 if(!section) {
  section=document.createElement('section');section.className='queue-panel review-group';
  const h=document.createElement('h2');h.textContent=({am_michael:'Michael',am_adam:'Adam · selected default',af_heart:'Heart'})[voice];h.className='queue-header';section.append(h);
  document.getElementById('samples').append(section);sections.set(voice,section);
 }
 const row=document.createElement('div');row.className='review-sample';
 const p=document.createElement('p');p.textContent=text;
 const audio=document.createElement('audio');audio.controls=true;audio.preload='none';audio.src=url;
 const a=document.createElement('a');a.href=url;a.download=downloadName;a.textContent='Download WAV';
 row.append(p,audio,a);section.append(row);
}
try {
 const response=await fetch(new URL('review-samples/manifest.json',new URL(import.meta.env.BASE_URL,document.baseURI)));
 if(response.ok) {
  for(const sample of await response.json()) addSample(sample.voice,sample.text,new URL(`review-samples/${sample.file}`,new URL(import.meta.env.BASE_URL,document.baseURI)).href,`${sample.voice}-${sample.file.split('/').pop()}`);
  status.textContent='24 locally generated samples are ready to play. Compare names, Torah terms and rhythm. Adam is the selected default voice.';
  generate.textContent='Regenerate samples locally';
 }
} catch { /* Local generation remains available without prepared samples. */ }
generate.onclick = async () => {
 generate.disabled=true;document.getElementById('samples').replaceChildren();sections.clear();urls.forEach(u=>URL.revokeObjectURL(u));urls.length=0;
 try {
  for(const voice of ['am_michael','am_adam','af_heart']) for(const filename of corpus) {
   const text=filenameToAnnouncement(filename);
   status.textContent=`Generating ${voice}: ${text}`;
   const blob=await client.generate(text,m=>{status.textContent=`${voice}: ${text} — ${m}`;},voice);
   const url=URL.createObjectURL(blob);urls.push(url);addSample(voice,text,url,`${voice}-${filename.replace(/\.[^.]+$/,'')}.wav`);
  }
  status.textContent='Samples ready. Compare clarity, names, terminology and rhythm before approving a voice.';
 }catch(error){status.textContent=error.message;}
 finally{client.dispose();generate.disabled=false;}
};
window.addEventListener('pagehide',()=>{client.dispose();urls.forEach(u=>URL.revokeObjectURL(u));});
