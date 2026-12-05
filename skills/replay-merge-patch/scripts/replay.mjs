import {readFile, stat} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
function put(obj,key,value) {
  Object.defineProperty(obj,key,{value,enumerable:true,configurable:true,writable:true});
}
/** Apply a decoded RFC 7396 patch. Inputs are JSON values and are never mutated. */
export function mergePatch(target,patch) {
  if (!record(patch)) return structuredClone(patch);
  const output = record(target) ? structuredClone(target) : {};
  for (const [key,value] of Object.entries(patch)) {
    if (value === null) {
      delete output[key];
    } else {
      const previous = Object.hasOwn(output,key) ? output[key] : undefined;
      put(output,key,mergePatch(previous,value));
    }
  }
  return output;
}
export function parsePointer(value) {
  if (typeof value!=='string' || !value.startsWith('/')) throw Error('Matrix mode needs a non-root JSON Pointer such as /settings/note.');
  const parts=value.slice(1).split('/');
  if (parts.some(p=>/~(?![01])/.test(p))) throw Error('Invalid JSON Pointer escape. Use ~0 for tilde and ~1 for slash.');
  return parts.map(p=>p.replaceAll('~1','/').replaceAll('~0','~'));
}
function presence(document,parts) {
  let value=document;
  for (const part of parts) {
    if (Array.isArray(value)) throw Error('Matrix pointers cannot pass through an array in the resource. Choose its containing object member to replace the whole array.');
    if (!record(value) || !Object.hasOwn(value,part)) return {present:false};
    value=value[part];
  }
  return {present:true,value:structuredClone(value)};
}
function changedPatch(patch,parts,variant) {
  const copy=structuredClone(patch);
  let parent=copy;
  for (const key of parts.slice(0,-1)) {
    if (!Object.hasOwn(parent,key)) {
      if (variant.name==='omitted') return copy;
      put(parent,key,{});
    }
    if (!record(parent[key])) throw Error('The pointer passes through a scalar or array in the patch. Choose an object member.');
    parent=parent[key];
  }
  const key=parts.at(-1);
  if (variant.name==='omitted') delete parent[key];
  else put(parent,key,variant.value);
  return copy;
}
export function matrix(target,patch,pointer) {
  if (!record(patch)) throw Error('Matrix mode varies one member of an object patch.');
  const parts=parsePointer(pointer);
  const before=presence(target,parts);
  const values=[{name:'omitted'},{name:'null',value:null},{name:'false',value:false},{name:'zero',value:0},{name:'empty-array',value:[]}];
  const cases=values.map(variant=>{
    const input=changedPatch(patch,parts,variant);
    const result=mergePatch(target,input);
    return {variant:variant.name,patch:input,field:presence(result,parts),result};
  });
  return {pointer,before,cases};
}
export function parseFixture(source) {
  const text=source.replace(/^\uFEFF/,'');
  let document;
  try {
    document=JSON.parse(text,(_key,value)=>{
      if(typeof value==='number' && (!Number.isFinite(value) || (Number.isInteger(value) && !Number.isSafeInteger(value)))) throw Error();
      return value;
    });
  } catch {throw Error('Invalid JSON or number outside the supported finite, safe integer range.');}

  // Native parsing established the grammar. Only a key token can precede a colon.
  // Scan the original text because native object construction keeps the last duplicate.
  const objects=[];
  for (const token of text.matchAll(/("(?:\\[\s\S]|[^"\\])*")\s*(:?)|[{}]/g)) {
    if (token[0]==='{') objects.push(new Set());
    else if (token[0]==='}') objects.pop();
    else if (token[2]===':') {
      const key=JSON.parse(token[1]);
      const names=objects.at(-1);
      if (names.has(key)) throw Error('Duplicate JSON member in the same object. Give each member a unique name.');
      names.add(key);
    }
  }
  return document;
}
async function readJson(path) {
  let raw;
  try {
    const info=await stat(path);
    if (!info.isFile() || info.size>262144) throw Error();
    raw=await readFile(path,'utf8');
  } catch {throw Error('Provide two readable JSON fixtures of at most 256 KiB each.');}
  return parseFixture(raw);
}
const usage='Usage: node replay.mjs RESOURCE.json PATCH.json [--matrix /member/path]';
async function main(args) {
  if(args.length===1 && ['--help','-h'].includes(args[0])) {console.log(usage);return;}
  if (!(args.length===2 || (args.length===4 && args[2]==='--matrix'))) throw Error(usage);
  const [target,patch]=await Promise.all(args.slice(0,2).map(readJson));
  const report=args.length===2 ? mergePatch(target,patch) : matrix(target,patch,args[3]);
  console.log(JSON.stringify(report,null,2));
}
if (process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1;});
}
