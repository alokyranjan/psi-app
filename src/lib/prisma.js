import { PrismaClient } from '@prisma/client';

const prismaClientSingleton = () => {
  return new PrismaClient({
    datasources: {
      db: {
        url: process.env.DATABASE_URL
      }
    },
    // Increase timeout for large datasets
    __internal: {
      engine: {
        requestTimeout: 60000, // 60 seconds
      }
    },
    log: process.env.NODE_ENV === 'development' ? ['query', 'error'] : ['error'],
  });
};

const globalForPrisma = globalThis;
const prisma = globalForPrisma.prisma ?? prismaClientSingleton();

export default prisma;

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma; 