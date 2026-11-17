import type { Prisma, User } from '@prisma/client';
import { db } from './db';
import { decrypt, encrypt } from './crypto';
import { HttpError, requireStaff } from './security';
import { adultOn, type IdentityDetails } from './validation';
export async function lockClient(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${id} FOR UPDATE`;
}
export async function approvedReview(tx: Prisma.TransactionClient, clientId: string) {
  const review=await tx.identityReview.findFirst({where:{clientId},orderBy:{createdAt:'desc'}});
  if(!review || review.status!=='APPROVED')throw new HttpError(409,'An employee must review your original ID before booking');
  const details=decrypt<IdentityDetails>(review.encryptedDetails,`identity:${clientId}`);
  if(!adultOn(details.dob) || details.expires<new Date().toISOString().slice(0,10))throw new HttpError(409,'An adult, unexpired ID must be reviewed before booking');
  return review;
}
export async function ownedAppointment(user: User,id: string) {
  const appointment=await db.appointment.findUnique({where:{id}});
  if(!appointment || (user.role!=='STAFF' && appointment.clientId!==user.id))throw new HttpError(404,'Appointment not found');
  return appointment;
}
export async function snapshot(user: User) {
  const staff=user.role==='STAFF';
  const [artists,reviews,intakes,appointments]=await Promise.all([
    db.artist.findMany({where:{active:true},orderBy:{name:'asc'}}),
    db.identityReview.findMany({where:staff?{}:{clientId:user.id},include:{client:{select:{name:true,email:true}}},orderBy:{createdAt:'desc'},take:200}),
    db.intake.findMany({where:staff?{}:{clientId:user.id},include:{client:{select:{name:true}}},orderBy:{signedAt:'desc'},take:200}),
    db.appointment.findMany({where:staff?{}:{clientId:user.id},include:{artist:true,client:{select:{name:true}},uploads:{select:{id:true,mimeType:true}},serviceRecord:{select:{id:true,visitAt:true,retainUntil:true,legalHold:true}}},orderBy:{createdAt:'desc'},take:200})
  ]);
  return {artists,reviews:reviews.map(({encryptedDetails,...review})=>({...review,details:decrypt<IdentityDetails>(encryptedDetails,`identity:${review.clientId}`)})),intakes:intakes.map(({encryptedDetails,...intake})=>({...intake,details:decrypt(encryptedDetails,`intake:${intake.clientId}`)})),appointments};
}
export async function completeService(user:User,id:string,details:{clientSignature:string;design:string}) {
  requireStaff(user);
  return db.$transaction(async tx=>{
    const target=await tx.appointment.findUnique({where:{id},select:{artistId:true}});
    if(!target)throw new HttpError(404,'Appointment not found');
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${target.artistId}))`;
    const appointment=await tx.appointment.findUnique({where:{id},include:{review:true,intake:true,artist:true}});
    if(!appointment)throw new HttpError(404,'Appointment not found');
    if(appointment.status!=='CONFIRMED')throw new HttpError(409,'Only a confirmed appointment can be completed');
    await lockClient(tx,appointment.clientId);
    const review=await approvedReview(tx,appointment.clientId);
    if(review.id!==appointment.reviewId)throw new HttpError(409,'ID details changed. Review and rebook the appointment.');
    const visitAt=new Date();
    if(appointment.startsAt>visitAt)throw new HttpError(409,'Service cannot be recorded before the appointment begins');
    const retainUntil=new Date(visitAt);retainUntil.setUTCFullYear(retainUntil.getUTCFullYear()+2);
    const identity=decrypt<IdentityDetails>(review.encryptedDetails,`identity:${appointment.clientId}`);
    const record=await tx.serviceRecord.create({data:{appointmentId:id,visitAt,retainUntil,encryptedSnapshot:encrypt({identity,clientSignature:details.clientSignature,design:details.design,bodyLocation:appointment.bodyRegion,artistName:appointment.artist.name,visitAt,originalIdRecheckedBy:user.id,soberAttestationAt:visitAt,aftercareGivenAt:visitAt,intakeId:appointment.intakeId,waiverVersion:appointment.intake.waiverVersion,waiverText:appointment.intake.waiverText},`service:${id}`)}});
    await tx.appointment.update({where:{id},data:{status:'COMPLETED'}});
    await tx.auditEvent.create({data:{actorId:user.id,action:'SERVICE_COMPLETED',targetId:id}});
    return record;
  });
}
