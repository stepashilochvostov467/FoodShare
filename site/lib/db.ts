import { PrismaClient } from '@prisma/client';
const singleton = globalThis as unknown as {db?: PrismaClient};
export const db = singleton.db ?? new PrismaClient();
if (process.env.NODE_ENV !== 'production') singleton.db = db;
