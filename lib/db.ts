import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
const globalDb = globalThis as unknown as { bytebitesDb?: PrismaClient };
export const db = globalDb.bytebitesDb ?? new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, max: 5 }),
});
if (process.env.NODE_ENV !== 'production') globalDb.bytebitesDb = db;
