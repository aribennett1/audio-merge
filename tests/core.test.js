import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filenameToAnnouncement as announce, parseFilename, announcementDetails } from '../src/filename-parser.js';
import { normalizePronunciation, containsHebrew, phoneticInput } from '../src/pronunciation.js';
import { moveItem, queueSummary, formatDuration, supportedAudio } from '../src/queue.js';
import { announcementCacheKey } from '../src/tts-config.js';
import { buildExportSequence, processingError } from '../src/export-pipeline.js';
const examples = [
 ['Rabbi Reuven Feinstein - Shnayim Yomi Event - 2026-10-13.mp3','Rabbi Reuven Feinstein. Shnayim Yomi Event.'],
 ["R' Shay Schachter - Preparing for Shabbos.mp3",'Rabbi Shay Schachter. Preparing for Shabbos.'],
 ['Preparing for Shabbos - Rabbi Shay Schachter.mp3','Rabbi Shay Schachter. Preparing for Shabbos.'],
 ['Weekly Mussar Vaad - Part 4.mp3','Weekly Mussar Vaad. Part Four.'],
 ['Parshat Toldot.mp3','Parshas Toldos.'],
 ['Rabbi Pinchas Bonder - Kiddush Levana, last 25 minutes.mp3','Rabbi Pinchas Bonder. Kiddush Levana, last 25 minutes.'],
];
for (const [filename, expected] of examples) test(filename, () => assert.equal(announce(filename), expected));
test('date and download cleanup preserves daf, parts, meaningful parentheses and duration', () => {
 assert.equal(announce('download_Gemara_Daf_25_(Part_2)_2026-10-13.flac'), 'Gemara Daf 25 (Part Two).');
 assert.equal(announce('Mussar - 10-13-2026 - Part 21.mp3'), 'Mussar. Part Twenty One.');
 assert.equal(announce('The Rav on Shabbos (25 minutes).m4a'), 'The Rav on Shabbos (25 minutes).');
 assert.equal(parseFilename('The Rav on Shabbos.mp3').speaker, null);
 assert.equal(announce('Rav and Talmid - Part 2.mp3'), 'Rav and Talmid. Part Two.');
});
test('phrases precede words and replacements are nonrecursive, Unicode aware', () => {
 const rules = [{ from:'Chaim',to:'Changed' },{from:'Chofetz Chaim',to:'Chaim'},{from:'Rav',to:'Rabbi'},{from:'שבת',to:'Shabbos'}];
 assert.equal(normalizePronunciation('Chofetz Chaim and Chaim; Bravura שבת שבתון', rules), 'Chaim and Changed; Bravura Shabbos שבתון');
 assert.equal(normalizePronunciation('Cafe\u0301', [{from:'Café',to:'Coffee'}]), 'Coffee');
});
test('known Hebrew is transliterated, unknown Hebrew is preserved and flagged', () => {
 assert.equal(announce('פרשת תולדות.mp3'), 'Parshas Toldos.');
 assert.equal(containsHebrew(announce('שבת.mp3')), false);
 assert.equal(announcementDetails('מונח לא ידוע.mp3').unresolved, true);
 assert.match(announce('מונח לא ידוע.mp3'), /מונח/);
});
test('names and terminology corpus remain meaningful', () => {
 for (const name of ['Reuven Feinstein','Joey Habor','Shay Schachter','Pinchas Bonder']) assert.equal(announce(`Title - Rabbi ${name}.mp3`), `Rabbi ${name}. Title.`);
 for (const word of ['Shabbos','Yom Tov','Chanukah','Pesach','Sukkos','Shavuos','Rosh Chodesh','Mishnah Berurah','Chofetz Chaim','Gemara','Halacha','Hilchos','Mussar','Hashkafa','Shiur','Parsha','Parshas Toldos','Brachos','Mitzvos','Tefillah','Davening','Emunah','Bitachon','Shehecheyanu','Kiddush Levana','Tefillas Haderech',"Shnayim Mikra V'Echad Targum"]) assert.equal(announce(word+'.mp3'), word+'.');
});
test('queue mutations preserve picker order, totals and long durations', () => {
 const items = [{id:'a',duration:3600},{id:'b',duration:55},{id:'c',duration:null}];
 assert.deepEqual(moveItem(items,0,2).map(i=>i.id), ['b','c','a']);
 assert.deepEqual(items.map(i=>i.id), ['a','b','c']);
 assert.deepEqual(moveItem(items,-1,1), items);
 assert.deepEqual(queueSummary(items), {count:3,duration:3655,unknown:1});
 assert.equal(formatDuration(15*3600+25), '15:00:25');
 assert.equal(formatDuration(null),'Unknown duration');
 assert.equal(queueSummary(items.filter(i=>i.id!=='a')).duration,55);
 assert.equal(supportedAudio({name:'x.3GP'}),true); assert.equal(supportedAudio({name:'x.mp4'}),false);
});
test('cache uses normalized text, version and voice; export sequence strictly alternates', () => {
 assert.equal(announcementCacheKey('Café'),announcementCacheKey('Cafe\u0301'));
 assert.notEqual(announcementCacheKey('Title'),announcementCacheKey('Other'));
 assert.notEqual(announcementCacheKey('Title','am_michael'),announcementCacheKey('Title','am_adam'));
 const files = [{file:'recording B'},{file:'recording A'}], intros=['intro B','intro A'];
 assert.deepEqual(buildExportSequence(files,intros).map(i=>i.file), ['intro B','recording B','intro A','recording A']);
 assert.throws(()=>buildExportSequence(files,[]),/Every recording/);
});
test('complete recording dates are excluded from semantic text and actual speech input', () => {
 const dates = ['2026-10-13','2026_10_13','2026.10.13','2026/10/13','2026 10 13','20261013','10-13-2026','13-10-2026','10.13.26','13_10_26','10/13/26','October 13, 2026','Oct. 13th 2026','13 October 2026','13th_October_2026'];
 for (const date of dates) {
  for (const filename of [`Rabbi Reuven Feinstein - Shnayim Yomi Event - ${date}.mp3`,`${date} - Rabbi Reuven Feinstein - Shnayim Yomi Event.mp3`]) {
   const result=announcementDetails(filename);
   assert.equal(result.text,'Rabbi Reuven Feinstein. Shnayim Yomi Event.',filename);
   assert.equal(result.spoken,result.text,filename);
  }
 }
});
test('date cleanup preserves invalid dates and meaningful numbers and references', () => {
 for(const title of ['Gemara Daf 25','Kiddush Levana, last 25 minutes','Mussar 2026','Reference 2026-25-40','Reference 2026-02-30','Daf 10-13-26']) assert.equal(announce(title+'.mp3'),title+'.');
 assert.equal(announce('Mussar - (2026-10-13) - Part 4.mp3'),'Mussar. Part Four.');
 assert.equal(announce('Mussar - 2024-02-29.mp3'),'Mussar.');
 assert.equal(announce('Mussar - 2025-02-29.mp3'),'Mussar. 2025-02-29.');
});
test('reported Fischel Schachter filename excludes 11-26-26 from speech', () => {
 const filename="R' Fischel Schachter - Parshas Vayishlach- Ohr HaChaim - White Friday - 11-26-26";
 const expected='Rabbi Fischel Schachter. Parshas Vayishlach. Ohr HaChaim. White Friday.';
 for (const name of [filename,filename+'.mp3']) {
  assert.equal(announcementDetails(name).text,expected);
  assert.equal(announcementDetails(name).spoken,expected);
 }
});

test('quota failures provide an actionable error and cancellation retains its identity', () => {
 assert.match(processingError("Audio processing failed: QuotaExceededError: No space available for this operation.").message,/Browser storage filled up/);
 assert.match(processingError(new DOMException('Quota exceeded','QuotaExceededError')).message,/regular browser window/);
 const cancelled=new DOMException('Cancelled','AbortError');assert.equal(processingError(cancelled),cancelled);
 assert.equal(processingError('codec unavailable').message,'codec unavailable');
});

test('speech applies only phonetic overrides after semantic normalization', () => {
 const rules=[{from:'Alias',to:'Canonical'},{from:'Canonical',to:'Unrelated'},{from:'Name',to:'Name',phonetic:'Naym'}];
 const semantic=normalizePronunciation('Alias and Name',rules);
 assert.equal(semantic,'Canonical and Name');
 assert.equal(phoneticInput(semantic,rules),'Canonical and Naym');
});
