import 'dotenv/config';
import {db} from '../lib/db';
try {
  if(!process.env.APP_URL)throw new Error('APP_URL is missing');
  const origin=new URL(process.env.APP_URL);
  if(origin.pathname!=='/'||origin.search)throw new Error('APP_URL must contain only the site origin');
  if(Buffer.from(process.env.DATA_ENCRYPTION_KEY||'','base64').length!==32)throw new Error('DATA_ENCRYPTION_KEY must decode to 32 bytes');
  await db.$queryRaw`SELECT 1`;
  console.log('Database connection passed. Tables:',await db.artist.count(),'artists,',await db.user.count(),'accounts.');
  console.log('Encryption key format passed. App origin:',origin.origin);
  console.log('Password-reset email:',process.env.RESEND_API_KEY&&process.env.MAIL_FROM?'configured; verify actual delivery':'not configured');
  console.log('Private reference-image storage:',process.env.S3_BUCKET?'configured; verify actual upload':'not configured');
}catch(error){console.error(error instanceof Error?error.message:'Connection check failed');process.exitCode=1;}finally{await db.$disconnect();}
