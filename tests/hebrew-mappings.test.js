import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { validateMappings, mergeMappings, unresolvedPhrases, loadMappings, serializeMappings, reconcilePublishedMappings } from '../src/hebrew-mappings.js';
import sharedMappings from '../src/hebrew-mappings.json' with { type: 'json' };
import { normalizePronunciation, rulesWithMappings } from '../src/pronunciation.js';
import { announcementDetails } from '../src/filename-parser.js';
import { importMappings } from '../scripts/import-hebrew-mappings.mjs';

test('local phrases resolve Hebrew, reuse in other filenames, preserve numbers and remain nonrecursive', () => {
 const mappings={'אור החיים':'Ohr HaChaim','דרשה':'Drasha'};
 const details=announcementDetails("R' Fischel Schachter - אור החיים - Part 4 - 11-26-26.mp3",mappings);
 assert.equal(details.text,'Rabbi Fischel Schachter. Ohr HaChaim. Part Four.');assert.equal(details.unresolved,false);assert.equal(details.spoken,details.text);
 assert.equal(announcementDetails('אור החיים - דרשה.mp3',mappings).text,'Ohr HaChaim. Drasha.');
 assert.equal(announcementDetails('דרשה.mp3',{'דרשה':'Drasha.'}).text,'Drasha.');
 assert.equal(announcementDetails('אור החייםון.mp3',mappings).unresolved,true);
 assert.deepEqual(unresolvedPhrases('Title. אור החיים. More. דרשה. אור החיים.'),['אור החיים','דרשה']);
 assert.equal(announcementDetails('דרשה.mp3',{'דרשה':'Shabbat'}).text,'Shabbat.','Do not recursively reapply semantic rules');
});
test('shared mappings are valid data and automatically regression-tested', () => {
 assert.deepEqual({...validateMappings(sharedMappings)},sharedMappings);
 for(const [hebrew,english] of Object.entries(sharedMappings)) assert.equal(normalizePronunciation(hebrew,rulesWithMappings()),english);
});
test('mapping files reject invalid entries, non-Latin replacements and prototype keys', () => {
 for(const bad of [[],null,'x',{'hello':'World'},{'שלום':''},{'שלום':'שלום'},{'שלום':{}},JSON.parse('{"__proto__":"bad"}')]) assert.throws(()=>validateMappings(bad));
 assert.throws(()=>validateMappings({'שלום':'One',' שלום ':'Two'}),/Conflicting/);
 assert.equal(validateMappings({' אור החיים ':'  Ohr   HaChaim '})['אור החיים'],'Ohr HaChaim');
 assert.equal(Object.getPrototypeOf(validateMappings({'שלום':'Shalom'})),null);
 assert.deepEqual({...mergeMappings({'שלום':'Old','דרשה':'Drasha'},{'שלום':'Shalom'})},{'שלום':'Shalom','דרשה':'Drasha'});
});
test('storage round-trip exports only phrase mappings and refuses corrupt data', () => {
 const data=serializeMappings({'שלום':'Shalom'});
 assert.deepEqual({...loadMappings({getItem:()=>data},'key')},{'שלום':'Shalom'});
 assert.deepEqual({...loadMappings({getItem:()=>null},'key')},{});
 assert.throws(()=>loadMappings({getItem:()=>'{broken'},'key'));
 assert.throws(()=>loadMappings({getItem:()=>{throw new Error('denied');}},'key'),/denied/);
});
test('terminal import merges data atomically, updates values, is repeatable and never changes a target on invalid input', async () => {
 const folder=await mkdtemp(join(tmpdir(),'hebrew-import-test-'));
 try {
  const target=join(folder,'dictionary.json'),source=join(folder,'new mappings.json');
  await writeFile(target,serializeMappings({'שלום':'Old','דרשה':'Drasha'}));
  await writeFile(source,serializeMappings({'שלום':'Shalom','אור החיים':'Ohr HaChaim'}));
  assert.deepEqual(await importMappings(source,target),{added:1,updated:1,unchanged:0});
  assert.deepEqual(JSON.parse(await readFile(target,'utf8')),{'שלום':'Shalom','דרשה':'Drasha','אור החיים':'Ohr HaChaim'});
  assert.deepEqual(await importMappings(source,target),{added:0,updated:0,unchanged:2});
  const previous=await readFile(target,'utf8');
  await writeFile(source,'{"שלום":"Hebrew","bad":123}');
  await assert.rejects(importMappings(source,target));assert.equal(await readFile(target,'utf8'),previous);
  await writeFile(source,'{broken');await assert.rejects(importMappings(source,target));assert.equal(await readFile(target,'utf8'),previous);
 }finally{await rm(folder,{recursive:true,force:true});}
});

test('published corrections supersede older local values without exporting repo-only entries', () => {
 assert.deepEqual({...reconcilePublishedMappings({'שלום':'Old','חדש':'New'},{'שלום':'Shalom','חיים':'Chaim'})},{'שלום':'Shalom','חדש':'New'});
});
