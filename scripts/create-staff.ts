import 'dotenv/config';
import {z} from 'zod';
import {db} from '../lib/db';
import {hashPassword} from '../lib/crypto';
const input=z.object({name:z.string().min(2),email:z.string().email().transform(s=>s.toLowerCase()),password:z.string().min(12).max(128)}).parse({name:process.env.STAFF_NAME,email:process.env.STAFF_EMAIL,password:process.env.STAFF_PASSWORD});
try{
  const existing=await db.user.findUnique({where:{email:input.email}});
  if(existing)throw new Error('That email already exists. This command never silently promotes or overwrites an account.');
  await db.user.create({data:{name:input.name,email:input.email,passwordHash:await hashPassword(input.password),role:'STAFF'}});
  console.log('Staff account created. Remove STAFF_PASSWORD from .env after this command.');
}finally{await db.$disconnect();}
