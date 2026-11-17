import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { randomBytes } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { ZodError, z } from 'zod';
import { db } from '@/lib/db';
import { encrypt, decrypt, hashPassword, verifyPassword, hashToken } from '@/lib/crypto';
import { audit, currentUser, HttpError, publicUser, rateLimit, readJson, requireOrigin, requireStaff, requireUser, startSession } from '@/lib/security';
import { adultOn, appointmentDecisionSchema, bookingSchema, identitySchema, intakeSchema, loginSchema, messageSchema, registerSchema, reviewDecisionSchema, serviceSchema, waiverText, waiverVersion, type IdentityDetails } from '@/lib/validation';
import { approvedReview, completeService, lockClient, ownedAppointment, snapshot } from '@/lib/operations';
import { downloadReference, storageReady, uploadReference } from '@/lib/storage';
import { sendReset } from '@/lib/mail';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const json=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}});

async function handle(request:Request,context:{params:Promise<{path:string[]}>}) {
  try {
    const path=(await context.params).path;
    const [resource,id,action]=path;
    const method=request.method;
    if(method!=='GET')requireOrigin(request);

    if(resource==='auth') {
      if(id==='me'&&method==='GET')return json({user:await currentUser().then(u=>u?publicUser(u):null)});
      if(id==='register'&&method==='POST') {
        const input=registerSchema.parse(await readJson(request));
        // A global and per-address limit remain effective across serverless instances.
        await rateLimit('registration-global',100);await rateLimit('registration:'+input.email,4);
        const user=await db.user.create({data:{name:input.name,email:input.email,passwordHash:await hashPassword(input.password)}});
        await startSession(user.id);return json({user:publicUser(user)},201);
      }
      if(id==='login'&&method==='POST') {
        const input=loginSchema.parse(await readJson(request));
        await rateLimit('login-global',300);await rateLimit('login:'+input.email,10);
        const user=await db.user.findUnique({where:{email:input.email}});
        // Run scrypt even when the email is unknown to reduce timing differences.
        const fallback='scrypt-131072:00000000000000000000000000000000:'+ '0'.repeat(128);
        const valid=await verifyPassword(input.password,user?.passwordHash??fallback);
        if(!user || !valid || user.role!==input.role)throw new HttpError(401,'Email or password is incorrect for this portal');
        await startSession(user.id);return json({user:publicUser(user)});
      }
      if(id==='logout'&&method==='POST') {
        const token=(await cookies()).get('bytebites_session')?.value;
        if(token)await db.session.deleteMany({where:{tokenHash:hashToken(token)}});
        (await cookies()).delete('bytebites_session');return json({ok:true});
      }
      if(id==='forgot'&&method==='POST') {
        if(!process.env.RESEND_API_KEY||!process.env.MAIL_FROM)throw new HttpError(503,'Password-reset email has not been configured. Contact the studio.');
        const {email}=z.object({email:z.string().email().transform(s=>s.toLowerCase())}).parse(await readJson(request));
        await rateLimit('forgot:'+email,3);await rateLimit('forgot-global',100);
        const user=await db.user.findUnique({where:{email}});
        if(user) {
          const token=randomBytes(32).toString('base64url');
          const reset=await db.passwordReset.create({data:{userId:user.id,tokenHash:hashToken(token),expiresAt:new Date(Date.now()+30*60_000)}});
          try{await sendReset(email,token);}catch{await db.passwordReset.delete({where:{id:reset.id}});throw new HttpError(503,'Unable to send reset email. Contact the studio.');}
        }
        return json({message:'If an account exists, a reset email will be sent.'});
      }
      if(id==='reset'&&method==='POST') {
        const input=z.object({token:z.string().min(20).max(200),password:z.string().min(12).max(128)}).parse(await readJson(request));
        await rateLimit('reset-global',100);
        const passwordHash=await hashPassword(input.password);
        await db.$transaction(async tx=>{
          const reset=await tx.passwordReset.findUnique({where:{tokenHash:hashToken(input.token)}});
          if(!reset)throw new HttpError(400,'Reset link is invalid or expired');
          const claimed=await tx.passwordReset.updateMany({where:{id:reset.id,usedAt:null,expiresAt:{gt:new Date()}},data:{usedAt:new Date()}});
          if(claimed.count!==1)throw new HttpError(400,'Reset link is invalid or expired');
          await tx.user.update({where:{id:reset.userId},data:{passwordHash}});
          await tx.session.deleteMany({where:{userId:reset.userId}});
          await tx.passwordReset.updateMany({where:{userId:reset.userId,usedAt:null},data:{usedAt:new Date()}});
        });return json({ok:true});
      }
      throw new HttpError(404,'Unknown authentication route');
    }

    const user=await requireUser();
    if(resource==='workspace'&&method==='GET')return json({...await snapshot(user),user:publicUser(user),storageReady:storageReady(),waiverText,waiverVersion});
    if(method!=='GET')await rateLimit('writes:'+user.id,100,60_000);

    if(resource==='identity'&&method==='POST'&&!id) {
      if(user.role!=='CLIENT')throw new HttpError(403,'Use a customer account to submit ID details');
      const details=identitySchema.parse(await readJson(request));
      if(!adultOn(details.dob)||details.expires<new Date().toISOString().slice(0,10))throw new HttpError(400,'Online booking requires an adult with a current ID');
      const review=await db.$transaction(async tx=>{
        await lockClient(tx,user.id);
        const item=await tx.identityReview.create({data:{clientId:user.id,encryptedDetails:encrypt(details,`identity:${user.id}`)}});
        await tx.auditEvent.create({data:{actorId:user.id,action:'ID_REVIEW_REQUESTED',targetId:item.id}});return item;
      });return json({id:review.id},201);
    }
    if(resource==='identity'&&method==='PATCH'&&id) {
      requireStaff(user);const input=reviewDecisionSchema.parse(await readJson(request));
      const review=await db.identityReview.findUnique({where:{id}});if(!review)throw new HttpError(404,'Review not found');
      const details=decrypt<IdentityDetails>(review.encryptedDetails,`identity:${review.clientId}`);
      if(input.status==='APPROVED'&&(!input.originalSeen||!input.nameMatches||!input.ageChecked||!adultOn(details.dob)||details.expires<new Date().toISOString().slice(0,10)))throw new HttpError(400,'Verify original ID, identity match, age and expiry');
      if(input.status==='CHANGES_NEEDED'&&!input.note)throw new HttpError(400,'Add a correction note');
      await db.$transaction(async tx=>{
        await lockClient(tx,review.clientId);
        const latest=await tx.identityReview.findFirst({where:{clientId:review.clientId},orderBy:{createdAt:'desc'}});
        if(latest?.id!==id)throw new HttpError(409,'A newer review exists');
        await tx.identityReview.update({where:{id},data:{status:input.status,note:input.note,reviewedById:user.id,reviewedAt:new Date()}});
        await tx.auditEvent.create({data:{actorId:user.id,action:'ID_'+input.status,targetId:id}});
      });return json({ok:true});
    }
    if(resource==='intakes'&&method==='POST') {
      if(user.role!=='CLIENT')throw new HttpError(403,'Customer account required');
      const details=intakeSchema.parse(await readJson(request));
      const intake=await db.intake.create({data:{clientId:user.id,encryptedDetails:encrypt(details,`intake:${user.id}`),waiverText,waiverVersion}});
      await audit(user.id,'INTAKE_SUBMITTED',intake.id);return json({id:intake.id},201);
    }
    if(resource==='appointments'&&method==='POST'&&!id) {
      if(user.role!=='CLIENT')throw new HttpError(403,'Customer account required');
      const input=bookingSchema.parse(await readJson(request));
      const startsAt=new Date(input.startsAt);
      if(startsAt<=new Date()||startsAt.getTime()>Date.now()+365*86400_000)throw new HttpError(400,'Choose a future time within the next year');
      const appointment=await db.$transaction(async tx=>{
        await lockClient(tx,user.id);const review=await approvedReview(tx,user.id);
        const intake=await tx.intake.findFirst({where:{clientId:user.id},orderBy:{signedAt:'desc'}});
        if(!intake)throw new HttpError(409,'Complete intake and consent before booking');
        const artist=await tx.artist.findFirst({where:{id:input.artistId,active:true}});
        if(!artist)throw new HttpError(400,'Artist is unavailable');
        return tx.appointment.create({data:{...input,clientId:user.id,reviewId:review.id,intakeId:intake.id,startsAt,endsAt:new Date(startsAt.getTime()+2*3600_000)}});
      });return json({id:appointment.id},201);
    }
    if(resource==='appointments'&&id&&method==='PATCH') {
      const input=appointmentDecisionSchema.parse(await readJson(request));
      await ownedAppointment(user,id);
      if(user.role!=='STAFF'&&(input.status!=='CANCELLED'||input.quoteCents!==undefined))throw new HttpError(403,'Employee access required');
      await db.$transaction(async tx=>{
        const appointment=await tx.appointment.findUniqueOrThrow({where:{id}});
        await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${appointment.artistId}))`;
        const current=await tx.appointment.findUniqueOrThrow({where:{id}});
        if(!['REQUESTED','CONFIRMED'].includes(current.status))throw new HttpError(409,'Appointment cannot be changed in its current state');
        if(input.status==='CONFIRMED') {
          await lockClient(tx,current.clientId);const review=await approvedReview(tx,current.clientId);
          if(review.id!==current.reviewId)throw new HttpError(409,'Client ID changed. Request a new booking after review.');
          if(current.startsAt<=new Date())throw new HttpError(409,'Appointment time has passed');
          const conflict=await tx.appointment.findFirst({where:{id:{not:id},artistId:current.artistId,status:'CONFIRMED',startsAt:{lt:current.endsAt},endsAt:{gt:current.startsAt}}});
          if(conflict)throw new HttpError(409,'This artist already has a booking that overlaps this time');
        }
        await tx.appointment.update({where:{id},data:input});
        await tx.auditEvent.create({data:{actorId:user.id,action:'APPOINTMENT_'+input.status,targetId:id}});
      });return json({ok:true});
    }
    if(resource==='appointments'&&id&&action==='messages') {
      await ownedAppointment(user,id);
      if(method==='GET') {
        const messages=await db.message.findMany({where:{appointmentId:id},include:{sender:{select:{name:true,role:true}}},orderBy:{sentAt:'asc'},take:500});
        return json(messages.map(({encryptedText,...message})=>({...message,text:decrypt<string>(encryptedText,`message:${id}`)})));
      }
      if(method==='POST') { const {text}=messageSchema.parse(await readJson(request));await db.message.create({data:{appointmentId:id,senderId:user.id,encryptedText:encrypt(text,`message:${id}`)}});return json({ok:true},201); }
    }
    if(resource==='appointments'&&id&&action==='complete'&&method==='POST') {
      const input=serviceSchema.parse(await readJson(request));return json(await completeService(user,id,input),201);
    }
    if(resource==='appointments'&&id&&action==='uploads'&&method==='POST') {
      const appointment=await ownedAppointment(user,id);
      return json({id:(await uploadReference(request,appointment.clientId,id)).id},201);
    }
    if(resource==='uploads'&&id&&method==='GET') {
      const upload=await db.upload.findUnique({where:{id}});
      if(!upload)throw new HttpError(404,'Image not found');await ownedAppointment(user,upload.appointmentId);
      const body=await downloadReference(upload);return new Response(new Uint8Array(body),{headers:{'Content-Type':upload.mimeType,'Content-Disposition':'inline','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
    }
    if(resource==='records'&&method==='GET') {
      requireStaff(user);const records=await db.serviceRecord.findMany({include:{appointment:{select:{clientId:true}}},orderBy:{visitAt:'desc'},take:200});
      await audit(user.id,'SERVICE_RECORDS_READ','records');
      return json(records.map(({encryptedSnapshot,...record})=>({...record,details:decrypt(encryptedSnapshot,`service:${record.appointmentId}`)})));
    }
    if(resource==='records'&&id&&method==='PATCH') {
      requireStaff(user);const {legalHold}=z.object({legalHold:z.boolean()}).parse(await readJson(request));
      await db.serviceRecord.update({where:{id},data:{legalHold}});await audit(user.id,'LEGAL_HOLD_'+legalHold,id);return json({ok:true});
    }
    throw new HttpError(404,'Route not found');
  }catch(error) {
    if(error instanceof HttpError)return json({error:error.message},error.status);
    if(error instanceof ZodError)return json({error:error.issues.map(i=>`${i.path.join('.')}: ${i.message}`).join('; ')},400);
    if(error instanceof Prisma.PrismaClientKnownRequestError&&error.code==='P2002')return json({error:'This record already exists. Sign in or use password reset.'},409);
    console.error('ByteBites operation failed',error instanceof Error?error.name:'unknown');
    return json({error:'Unable to complete the request. Check server configuration and try again.'},500);
  }
}
export {handle as GET,handle as POST,handle as PATCH};
