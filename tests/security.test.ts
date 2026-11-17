import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {hashPassword,verifyPassword,encrypt,decrypt} from '../lib/crypto';
import {adultOn} from '../lib/validation';
process.env.DATA_ENCRYPTION_KEY=randomBytes(32).toString('base64');
test('passwords are salted and verified without storing plaintext',async()=>{
 const password=randomBytes(20).toString('hex');const a=await hashPassword(password),b=await hashPassword(password);
 assert.notEqual(a,b);assert.ok(!a.includes(password));assert.equal(await verifyPassword(password,a),true);assert.equal(await verifyPassword('incorrect',a),false);
});
test('encrypted records reject tampering and the wrong client context',()=>{
 const encrypted=encrypt({address:'Fictional street'},'identity:a');
 assert.ok(!encrypted.includes('Fictional'));assert.deepEqual(decrypt(encrypted,'identity:a'),{address:'Fictional street'});
 assert.throws(()=>decrypt(encrypted,'identity:b'));
 const fields=encrypted.split('.');const data=Buffer.from(fields[3],'base64');data[0]^=1;fields[3]=data.toString('base64');assert.throws(()=>decrypt(fields.join('.'),'identity:a'));
});
test('adult cutoff handles the day before and the eighteenth birthday',()=>{
 const now=new Date('2026-11-12T12:00:00Z');assert.equal(adultOn('2008-11-13',now),false);assert.equal(adultOn('2008-11-12',now),true);
});
