import {PGlite} from '@electric-sql/pglite';
import {PGLiteSocketServer} from '@electric-sql/pglite-socket';
import {readFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
const url='http://127.0.0.1:3300';
process.env.APP_URL=url;
process.env.DATABASE_URL='postgresql://test:test@127.0.0.1:55432/postgres';
process.env.DIRECT_URL=process.env.DATABASE_URL;
process.env.DATA_ENCRYPTION_KEY=randomBytes(32).toString('base64');
const pg=await PGlite.create();
await pg.exec(readFileSync('prisma/migrations/20261112000000_initial/migration.sql','utf8'));
const server=new PGLiteSocketServer({db:pg,port:55432,host:'127.0.0.1',maxConnections:20});await server.start();
const {db}=await import('../lib/db');
const {hashPassword,hashToken}=await import('../lib/crypto');
const next=spawn(process.execPath,['node_modules/next/dist/bin/next','dev','--webpack','--hostname','127.0.0.1','--port','3300'],{env:{...process.env,BYTEBITES_TEST_DIST:'.next-test-'+Date.now(),NEXT_TELEMETRY_DISABLED:'1'},stdio:['ignore','pipe','pipe']});
let logs='';next.stdout.on('data',chunk=>logs+=String(chunk));next.stderr.on('data',chunk=>logs+=String(chunk));
class Client {
 cookie='';
 async call(path:string,method='GET',body?:unknown,expected=200,origin=url){
  const response=await fetch(url+'/api/'+path,{signal:AbortSignal.timeout(45000),method,headers:{...(body?{'Content-Type':'application/json','Origin':origin}:{}),...(this.cookie?{Cookie:this.cookie}:{})},body:body?JSON.stringify(body):undefined});
  const data=await response.json();assert.equal(response.status,expected,path+': '+JSON.stringify(data));
  const cookie=response.headers.get('set-cookie');if(cookie)this.cookie=cookie.split(';')[0];return data;
 }
}
try {
 for(let attempt=0;attempt<100;attempt++){
  try{const result=await fetch(url+'/api/auth/me');if(result.ok)break;}catch{}
  await new Promise(resolve=>setTimeout(resolve,400));
  if(attempt===99)throw new Error('Next server did not become ready');
 }
 await db.artist.create({data:{id:'test-artist',name:'Sample artist',specialty:'Fine line',bio:'Test profile'}});
 const password=randomBytes(20).toString('hex');
 const staff=await db.user.create({data:{name:'Test employee',email:'staff@example.test',role:'STAFF',passwordHash:await hashPassword(password)}});
 const employee=new Client(),a=new Client(),b=new Client(),anon=new Client();
 await employee.call('auth/login','POST',{email:staff.email,password,role:'STAFF'});
 const customer=await a.call('auth/register','POST',{name:'Test customer A',email:'a@example.test',password},201);
 await b.call('auth/register','POST',{name:'Test customer B',email:'b@example.test',password},201);
 await anon.call('workspace','GET',undefined,401);
 await a.call('identity','POST',{legalName:'Sample name',dob:'1998-04-12',address:'123 Fictional Street',documentType:'Passport',expires:'2030-04-12'},403,'https://untrusted.example');
 const booking={artistId:'test-artist',startsAt:new Date(Date.now()+86400_000).toISOString(),service:'Custom tattoo',idea:'A botanical design',bodyRegion:'Left forearm',sizeInches:4,placement3D:{region:'Left forearm',point:[.8,.2,.1],normal:[0,0,1]}};
 await a.call('appointments','POST',booking,409);
 const review=await a.call('identity','POST',{legalName:'Sample name',dob:'1998-04-12',address:'123 Fictional Street',documentType:'Passport',expires:'2030-04-12'},201);
 await a.call('identity/'+review.id,'PATCH',{status:'APPROVED',note:'',originalSeen:true,nameMatches:true,ageChecked:true},403);
 await employee.call('identity/'+review.id,'PATCH',{status:'APPROVED',note:'Original checked in person',originalSeen:true,nameMatches:true,ageChecked:true});
 await a.call('intakes','POST',{phone:'555-0100000',health:'Fictional health note',signature:'Sample name',consent:true},201);
 const appointment=await a.call('appointments','POST',booking,201);
 const staffView=await employee.call('workspace');assert.equal(staffView.appointments[0].id,appointment.id);assert.equal(staffView.intakes[0].details.health,'Fictional health note');
 const otherView=await b.call('workspace');assert.equal(otherView.appointments.length,0);assert.equal(otherView.intakes.length,0);assert.equal(otherView.reviews.length,0);
 await b.call('appointments/'+appointment.id+'/messages','GET',undefined,404);
 await a.call('appointments/'+appointment.id,'PATCH',{status:'CONFIRMED'},403);
 await employee.call('appointments/'+appointment.id,'PATCH',{status:'CONFIRMED',quoteCents:15000});
 assert.equal((await a.call('workspace')).appointments[0].status,'CONFIRMED');
 await a.call('appointments/'+appointment.id+'/messages','POST',{text:'A private design question'},201);
 await employee.call('appointments/'+appointment.id+'/messages','POST',{text:'Artist reply'},201);
 assert.equal((await a.call('appointments/'+appointment.id+'/messages')).length,2);
 const duplicate=await a.call('appointments','POST',booking,201);
 await employee.call('appointments/'+duplicate.id,'PATCH',{status:'CONFIRMED'},409);
 const simultaneousBooking={...booking,startsAt:new Date(Date.now()+2*86400_000).toISOString()};
 const parallelOne=await a.call('appointments','POST',simultaneousBooking,201);
 const parallelTwo=await a.call('appointments','POST',simultaneousBooking,201);
 const statuses=await Promise.all([parallelOne.id,parallelTwo.id].map(async id=>{
   const response=await fetch(url+'/api/appointments/'+id,{method:'PATCH',headers:{'Content-Type':'application/json',Origin:url,Cookie:employee.cookie},body:JSON.stringify({status:'CONFIRMED'}),signal:AbortSignal.timeout(45000)});
   await response.text();return response.status;
 }));
 assert.deepEqual(statuses.sort(),[200,409],'Concurrent approvals must reserve only one overlapping slot');
 const stored=await db.identityReview.findUniqueOrThrow({where:{id:review.id}});assert.ok(!stored.encryptedDetails.includes('Fictional'));
 const complete={clientSignature:'Sample name',design:'Final botanical design',originalIdRechecked:true,soberAttestation:true,aftercareGiven:true};
 await employee.call('appointments/'+appointment.id+'/complete','POST',complete,409);
 await db.appointment.update({where:{id:appointment.id},data:{startsAt:new Date(Date.now()-3600_000),endsAt:new Date(Date.now()-1000)}});
 const record=await employee.call('appointments/'+appointment.id+'/complete','POST',complete,201);
 assert.equal(new Date(record.retainUntil).getUTCFullYear(),new Date(record.visitAt).getUTCFullYear()+2);
 await a.call('records','GET',undefined,403);
 await employee.call('records/'+record.id,'PATCH',{legalHold:true});
 assert.equal((await employee.call('records'))[0].legalHold,true);
 // An updated ID request must invalidate the old approval for new bookings.
 await a.call('identity','POST',{legalName:'Sample name',dob:'1998-04-12',address:'456 New Fictional Street',documentType:'Passport',expires:'2030-04-12'},201);
 await a.call('appointments','POST',booking,409);
 // Atomic reset consumes the token once and revokes existing sessions.
 const token=randomBytes(32).toString('base64url');
 await db.passwordReset.create({data:{userId:customer.user.id,tokenHash:hashToken(token),expiresAt:new Date(Date.now()+60000)}});
 await anon.call('auth/reset','POST',{token,password:password+'new'});
 assert.equal((await a.call('auth/me')).user,null);
 await anon.call('auth/reset','POST',{token,password:password+'new'},400);
 await b.call('auth/logout','POST',{});assert.equal((await b.call('auth/me')).user,null);
 console.log('PASS: separate customer/staff sessions, shared database records, ID gate, intake, appointments, overlap prevention, private messages, encrypted records, retention/holds, password reset and logout.');
}catch(error){console.error(logs.slice(-6000));throw error;}
finally{next.kill('SIGTERM');await new Promise(resolve=>next.once('exit',resolve));await db.$disconnect();await server.stop();await pg.close();}
