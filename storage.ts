import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { randomUUID } from 'node:crypto';
import { fileTypeFromBuffer } from 'file-type';
import { db } from './db';
import { encrypt, decrypt } from './crypto';
import { HttpError } from './security';
export function storageReady() { return !!(process.env.S3_BUCKET && process.env.S3_REGION && process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY); }
function storage() {
  if (!storageReady()) throw new HttpError(503,'Reference image storage has not been configured');
  return new S3Client({region:process.env.S3_REGION,endpoint:process.env.S3_ENDPOINT || undefined,forcePathStyle:process.env.S3_FORCE_PATH_STYLE==='true',credentials:{accessKeyId:process.env.S3_ACCESS_KEY_ID!,secretAccessKey:process.env.S3_SECRET_ACCESS_KEY!}});
}
async function limitedBody(request: Request, maximum: number) {
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400,'Missing upload');
  const chunks: Uint8Array[]=[]; let length=0;
  while (true) {
    const part=await reader.read(); if(part.done)break;
    length+=part.value.length;
    if(length>maximum){await reader.cancel();throw new HttpError(413,'Upload must be under 3 MB');}
    chunks.push(part.value);
  }
  return Buffer.concat(chunks);
}
export async function uploadReference(request: Request, ownerId: string, appointmentId: string) {
  const client=storage();
  const body=await limitedBody(request,3*1024*1024);
  const type=await fileTypeFromBuffer(body);
  if(!type || !['image/jpeg','image/png','image/webp'].includes(type.mime))throw new HttpError(400,'Only JPEG, PNG and WEBP images are accepted');
  const objectKey=`references/${ownerId}/${randomUUID()}.enc`;
  const context=`reference:${ownerId}:${appointmentId}`;
  await client.send(new PutObjectCommand({Bucket:process.env.S3_BUCKET,Key:objectKey,Body:encrypt(body.toString('base64'),context),ContentType:'application/octet-stream',...(process.env.S3_SSE==='AES256'?{ServerSideEncryption:'AES256' as const}:{})}));
  try {
    return await db.upload.create({data:{ownerId,appointmentId,objectKey,encryptedName:encrypt('reference.'+type.ext,context),mimeType:type.mime,sizeBytes:body.length}});
  }catch(error){await client.send(new DeleteObjectCommand({Bucket:process.env.S3_BUCKET,Key:objectKey})).catch(()=>{});throw error;}
}
export async function downloadReference(upload: {objectKey:string;ownerId:string;appointmentId:string}) {
  const result=await storage().send(new GetObjectCommand({Bucket:process.env.S3_BUCKET,Key:upload.objectKey}));
  const encrypted=await result.Body?.transformToString();
  if(!encrypted)throw new HttpError(404,'Image unavailable');
  return Buffer.from(decrypt<string>(encrypted,`reference:${upload.ownerId}:${upload.appointmentId}`),'base64');
}
