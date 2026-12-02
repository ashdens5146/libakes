import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
test('origin checks handle Next development loopback normalization without trusting forwarded hosts',async()=>{
 const directory=mkdtempSync(join(tmpdir(),'libakes-origin-'));process.env.LIBAKES_DATA_DIR=directory;
 const oldMode=process.env.NODE_ENV;const oldUrl=process.env.APP_URL;delete process.env.APP_URL;Object.assign(process.env,{NODE_ENV:'development'});
 const {assertOrigin,service}=await import('../lib/server/http');
 const request=(origin:string,host:string,url='http://localhost:3000/api/auth/login')=>new Request(url,{method:'POST',headers:{Origin:origin,Host:host,'X-Forwarded-Host':'evil.example'}});
 try{
  assert.doesNotThrow(()=>assertOrigin(request('http://127.0.0.1:3000','127.0.0.1:3000')));
  assert.throws(()=>assertOrigin(request('http://evil.example:3000','evil.example:3000')),/website/);
  assert.throws(()=>assertOrigin(request('http://127.0.0.1:4000','127.0.0.1:4000')),/website/);
  assert.throws(()=>assertOrigin(request('https://127.0.0.1:3000','127.0.0.1:3000')),/website/);
  Object.assign(process.env,{NODE_ENV:'production'});
  assert.throws(()=>assertOrigin(request('http://127.0.0.1:3000','127.0.0.1:3000')),/website/);
  process.env.APP_URL='https://bakery.example';
  assert.doesNotThrow(()=>assertOrigin(request('https://bakery.example','untrusted.example')));
  assert.throws(()=>assertOrigin(request('http://localhost:3000','localhost:3000')),/website/);
 }finally{service.close();rmSync(directory,{recursive:true,force:true});delete process.env.LIBAKES_DATA_DIR;if(oldMode===undefined)Reflect.deleteProperty(process.env,'NODE_ENV');else Object.assign(process.env,{NODE_ENV:oldMode});if(oldUrl===undefined)delete process.env.APP_URL;else process.env.APP_URL=oldUrl;}
});
