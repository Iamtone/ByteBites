import 'dotenv/config';
import {db} from '../lib/db';
try{
  const candidates=await db.serviceRecord.findMany({where:{retainUntil:{lte:new Date()},legalHold:false},select:{id:true,visitAt:true,retainUntil:true},orderBy:{retainUntil:'asc'}});
  console.log(JSON.stringify({reportDate:new Date().toISOString(),candidatesForManualReview:candidates},null,2));
}finally{await db.$disconnect();}
