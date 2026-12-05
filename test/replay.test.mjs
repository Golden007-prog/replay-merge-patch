import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFile, mkdtemp, writeFile, unlink, rmdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {mergePatch,matrix,parsePointer,parseFixture} from '../skills/replay-merge-patch/scripts/replay.mjs';

const root=new URL('../skills/replay-merge-patch/',import.meta.url);
const path=name=>fileURLToPath(new URL(name,root));
const read=async name=>JSON.parse(await readFile(new URL('examples/'+name+'.json',root),'utf8'));
const vectors=[
  [{a:'b'},{a:'c'},{a:'c'}],
  [{a:'b'},{b:'c'},{a:'b',b:'c'}],
  [{a:'b'},{a:null},{}],
  [{a:'b',b:'c'},{a:null},{b:'c'}],
  [{a:['b']},{a:'c'},{a:'c'}],
  [{a:'c'},{a:['b']},{a:['b']}],
  [{a:{b:'c'}},{a:{b:'d',c:null}},{a:{b:'d'}}],
  [{a:[{b:'c'}]},{a:[1]},{a:[1]}],
  [['a','b'],['c','d'],['c','d']],
  [{a:'b'},['c'],['c']],
  [{a:'foo'},null,null],
  [{a:'foo'},'bar','bar'],
  [{e:null},{a:1},{e:null,a:1}],
  [[1,2],{a:'b',c:null},{a:'b'}],
  [{},{a:{bb:{ccc:null}}},{a:{bb:{}}}]
];
test('all fifteen Appendix A merge-patch examples',()=>{
  for (const [target,patch,expected] of vectors) assert.deepEqual(mergePatch(target,patch),expected);
});
test('matrix preserves sibling patch, represents absence and keeps typed values',async()=>{
  const target=await read('project'), patch=await read('rename');
  const original=structuredClone(target),oldPatch=structuredClone(patch);
  const report=matrix(target,patch,'/settings/reminder');
  assert.deepEqual(report.before,{present:true,value:'weekly'});
  assert.deepEqual(report.cases.map(c=>c.field),[{present:true,value:'weekly'},{present:false},{present:true,value:false},{present:true,value:0},{present:true,value:[]}]);
  for (const c of report.cases) {
    assert.equal(c.result.name,'Spring notebook');
    assert.equal(c.result.settings.theme,'mint');
    assert.deepEqual(c.result.labels,['spring']);
  }
  assert.deepEqual(target,original);assert.deepEqual(patch,oldPatch);
});
test('prototype-like names remain ordinary own members',()=>{
  const target=JSON.parse('{"__proto__":{"old":1},"constructor":3}');
  const patch=JSON.parse('{"__proto__":{"old":null,"new":2},"constructor":{"prototype":"value"},"toString":false}');
  const want=JSON.parse('{"__proto__":{"new":2},"constructor":{"prototype":"value"},"toString":false}');
  assert.deepEqual(mergePatch(target,patch),want);
  assert.deepEqual(matrix({}, {},'/__proto__/constructor').cases[3].field,{present:true,value:0});
  assert.equal(Object.hasOwn(Object.prototype,'new'),false);
});
test('escaped names, empty keys and missing parent containers',()=>{
  const result=matrix({'a/b':{'~stuff':1}}, {},'/a~1b/~0stuff');
  assert.deepEqual(result.before,{present:true,value:1});
  assert.deepEqual(result.cases[0].patch,{});
  assert.deepEqual(result.cases[1].result,{'a/b':{}});
  assert.deepEqual(matrix({}, {},'/').cases[4].result,{'':[]});
  assert.deepEqual(parsePointer('/~01'),['~1']);
});
test('reject malformed member paths or traversing array patches',()=>{
  for(const bad of ['','relative','/a~2b']) assert.throws(()=>parsePointer(bad));
  assert.throws(()=>matrix({},[], '/a'));
  assert.throws(()=>matrix({},{a:[0,1]},'/a/1'));
});
test('a matrix can address an entire array but cannot traverse one in either input',()=>{
  const resource={empty:{records:[{x:1}]}};
  assert.throws(()=>matrix(resource,{},'/empty/records/0/x'),/array in the resource/);
  assert.throws(()=>matrix(resource.empty.records,{},'/0/x'),/array in the resource/);
  assert.throws(()=>matrix({},resource,'/empty/records/0/x'),/array in the patch/);
  const whole=matrix(resource,{},'/empty/records');
  assert.deepEqual(whole.before,{present:true,value:[{x:1}]});
  assert.deepEqual(whole.cases.at(-1).result,{empty:{records:[]}});
  assert.deepEqual(matrix({'0':{x:1}}, {}, '/0/x').before,{present:true,value:1});
});
test('duplicate member names in the same object are rejected after escape decoding',()=>{
  for(const source of ['{"a":1,"a":2}','[{"outer":{"a":1,"\\u0061":2}}]','{"__proto__":1,"__proto__":2}',
    '{"x\\/y":1,"x/y":2}','{"":5,"":6}']) assert.throws(()=>parseFixture(source),/Duplicate JSON member/);
  const valid='[{"a":"a } : {"},{"a":{"a":1}}]';
  assert.deepEqual(parseFixture(valid),JSON.parse(valid));
});
test('CLI returns no replay result for duplicate keys in either input or an array-element matrix',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'replay-matrix-test-'));
  const input=join(dir,'input.json');
  t.after(async()=>{await unlink(input);await rmdir(dir);});
  const cli=(...args)=>spawnSync(process.execPath,[path('scripts/replay.mjs'),...args],{encoding:'utf8'});
  await writeFile(input,'{"x":{"a":true,"\\u0061":false}}');
  for(const args of [[input,path('examples/rename.json')],[path('examples/project.json'),input]]) {
    const run=cli(...args);
    assert.equal(run.status,1);assert.equal(run.stdout,'');assert.match(run.stderr,/Duplicate JSON member/);
  }
  await writeFile(input,'{"empty":{"records":[{"x":1}]}}');
  const run=cli(input,path('examples/rename.json'),'--matrix','/empty/records/0/x');
  assert.equal(run.status,1);assert.equal(run.stdout,'');assert.match(run.stderr,/array in the resource/);
});
test('CLI replaces the entire document with an array',()=>{
  const p=spawnSync(process.execPath,[path('scripts/replay.mjs'),path('examples/project.json'),path('examples/replace.json')],{encoding:'utf8',cwd:fileURLToPath(new URL('..',root))});
  assert.equal(p.status,0,p.stderr);assert.deepEqual(JSON.parse(p.stdout),['single','replacement']);
});
