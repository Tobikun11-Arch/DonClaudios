import mongoose from 'mongoose';
import {env} from './env';

export async function connectDb() {
  mongoose.set('strictQuery', true);
  // Many serverless copies run at once; the default pool of 100 each can hit the Atlas connection cap.
  await mongoose.connect(env.MONGO_URI, {maxPoolSize: 10});
}