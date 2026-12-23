import mongoose from 'mongoose';

export type StorageMode = 'mongodb' | 'local-atomic-store';

let storageMode: StorageMode = 'local-atomic-store';
let mongoConnected = false;

export async function initializeDatabase(): Promise<StorageMode> {
  const mongoUri = process.env.MONGODB_URI?.trim();
  if (!mongoUri) {
    storageMode = 'local-atomic-store';
    mongoConnected = false;
    return storageMode;
  }

  try {
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 6000,
    });
    storageMode = 'mongodb';
    mongoConnected = true;
    return storageMode;
  } catch (err) {
    console.warn('[RailReserve DB] MongoDB connection failed, falling back to local atomic store:', (err as Error).message);
    storageMode = 'local-atomic-store';
    mongoConnected = false;
    return storageMode;
  }
}

export function getStorageMode(): StorageMode {
  return storageMode;
}

export function isMongoConnected(): boolean {
  return mongoConnected && mongoose.connection.readyState === 1;
}
