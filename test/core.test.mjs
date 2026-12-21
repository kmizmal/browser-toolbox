import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {formatJson,minifyJson,validateJson} from '../src/core/json.mjs';
import {encodeBase64,decodeBase64,encodeUrl,decodeUrl} from '../src/core/encoding.mjs';
import {timestampToDate as date,dateToTimestamp as stamp} from '../src/core/timestamp.mjs';
import {countText} from '../src/core/text.mjs';

test('JSON formatting preserves data lexemes, escapes, duplicate keys and primitive values',()=>{
  const text=String.raw`{ "id":90071992547409931234,"id":1e+02,"s":"  :{},[] \" \\ \u0031"}`;
  assert.equal(minifyJson(text),text.replace('{ "', '{"'));
  assert.equal(minifyJson(formatJson(text,4)),minifyJson(text));
  assert.equal(formatJson('[{},[true,null],[]]',2),'[\n  {},\n  [\n    true,\n    null\n  ],\n  []\n]');
  for(const s of ['null','false','1e1000','"中"']){assert.equal(validateJson(s),true);assert.equal(formatJson(s),s);}
  assert.equal(formatJson('{"a":1}',4),'{\n    "a": 1\n}');
});
test('JSON rejects invalid source before formatting',()=>{
  for(const s of ['','  ','{"x":}', 'true false','[1,]', '{"a":NaN}']) for(const f of [formatJson,minifyJson,validateJson])assert.throws(()=>f(s),/JSON/);
});
test('UTF-8 Base64 round trips Unicode including BOM and long strings',()=>{
  for(const s of ['', '中🙂', '\uFEFFbom', 'x'.repeat(100000)])assert.equal(decodeBase64(encodeBase64(s)),s);
  assert.equal(encodeBase64('中'),'5Lit');assert.equal(decodeBase64('Y Q\v\r\n'),'a');
  for(const bad of ['YQ=','Y===','A','a-b_','a=b=','/w=='])assert.throws(()=>decodeBase64(bad));
});
test('URL component percent-encoding does not treat plus as a space',()=>{
  assert.equal(encodeUrl('a+b c/'),'a%2Bb%20c%2F');assert.equal(decodeUrl('a+b%20c'),'a+b c');
  for(const s of ['', '中🙂'])assert.equal(decodeUrl(encodeUrl(s)),s);
  for(const s of ['%','%GG','%ff'])assert.throws(()=>decodeUrl(s));
});
test('UTC: exact fractions, leap dates, four-digit-year bounds',()=>{
  assert.equal(date('-0.001'),'1969-12-31 23:59:59.999');
  assert.equal(stamp('1969-12-31T23:59:59.999'),'-0.001');
  assert.equal(stamp('1970-01-01 00:00'),'0');assert.equal(stamp('1970-01-01T00:00:00.010'),'0.01');
  for(const s of ['0000-02-29 12:34:56.789','0099-01-01 00:00:00.013','2000-02-29 22:12:34.456','9999-12-31 23:59:59.999'])for(const u of ['seconds','milliseconds'])assert.equal(date(stamp(s,u),u),s);
  for(const s of ['1900-02-29 00:00','2024-02-30 00:00','2024-05-01 24:00','10000-01-01 00:00','2024-01-01 00:00:60',''])assert.throws(()=>stamp(s));
  for(const s of ['-62167219200.001','253402300800','1e2','1.0001','', 'Infinity'])assert.throws(()=>date(s));
  assert.throws(()=>date('0.1','milliseconds'));
});
test('local DST gaps rejected; overlaps choose earlier instant',()=>{
  const mod=new URL('../src/core/timestamp.mjs',import.meta.url).href;
  const js="import assert from 'node:assert/strict';import {dateToTimestamp as t,timestampToDate as d} from "+JSON.stringify(mod)+";assert.throws(()=>t('2024-03-10 02:30','seconds','local'));assert.equal(t('2024-11-03 01:30','seconds','local'), '1730611800');assert.equal(d('1730615400','seconds','local'),'2024-11-03 01:30:00.000');";
  const res=spawnSync(process.execPath,['--input-type=module','-e',js],{encoding:'utf8',env:{...process.env,TZ:'America/New_York'}});
  assert.equal(res.status,0,res.stderr);
});
test('text counts code points, JS whitespace and mixed newlines',()=>{
  assert.deepEqual(countText(''),{characters:0,nonWhitespace:0,symbols:0,lines:0});
  assert.deepEqual(countText('🙂\r\n \u00a0A\r\n\n'),{characters:9,nonWhitespace:2,symbols:1,lines:4});
  assert.deepEqual(countText('e\u0301\r👩‍💻'),{characters:6,nonWhitespace:5,symbols:2,lines:2});
});

test('text counts Unicode punctuation and symbols, not letters, digits or whitespace',()=>{
  assert.equal(countText('中文，。!?￥€+×💡').symbols,9);
  assert.equal(countText('中文 A₁2\u00a0\r\n').symbols,0);
  assert.equal(countText('❤️👩\u200d💻1️⃣').symbols,3);
});
