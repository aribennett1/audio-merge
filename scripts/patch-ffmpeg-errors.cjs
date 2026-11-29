// Propagate uncaught worker crashes to pending wrapper calls instead of hanging.
const fs=require('node:fs');
const path=require('node:path');
const file=path.join(__dirname,'../public/ffmpeg/ffmpeg.js');
let code=fs.readFileSync(file,'utf8');
const marker='FFmpeg worker crashed';
if(!code.includes(marker)) {
 const needle='this.#o()),this.#i({type:t.LOAD';
 if(!code.includes(needle)) throw new Error('Review FFmpeg wrapper crash-handler patch after upstream changes.');
 const replacement='this.#o(),this.#e.addEventListener("error",(e=>{const s=new Error(e.message||"FFmpeg worker crashed");for(const e of Object.keys(this.#s)){this.#s[e](s);delete this.#s[e];delete this.#t[e]}this.terminate()}))),this.#i({type:t.LOAD';
 code=code.replace(needle,replacement);fs.writeFileSync(file,code);
}
