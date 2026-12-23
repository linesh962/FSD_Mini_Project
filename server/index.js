import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { readFileSync } from 'fs';
import extras from './extras.js';
import routes from './routes.js';
import { Career, Job } from './models.js';

const app = express();
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));
app.use(express.json({ limit: '1mb' }));
app.use('/api', extras);
app.use('/api', routes);
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 500).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'File is larger than 5 MB' : 'Something went wrong on the server' });
});

const port = process.env.PORT || 5000;

// Uses MONGO_URI if set; otherwise starts a built-in MongoDB so no install is needed
async function connectDB() {
  if (process.env.MONGO_URI) return mongoose.connect(process.env.MONGO_URI);
  console.log('No MONGO_URI set: starting built-in MongoDB (first run downloads it, data resets on stop)');
  const { MongoMemoryServer } = await import('mongodb-memory-server');
  const mem = await MongoMemoryServer.create();
  return mongoose.connect(mem.getUri('careerai'));
}
connectDB()
  .then(async () => {
    if (!(await Career.countDocuments())) {
      await Career.insertMany(JSON.parse(readFileSync(new URL('./data/careers.json', import.meta.url))));
      console.log('Seeded careers');
    }
    if (!(await Job.countDocuments())) {
      await Job.insertMany(JSON.parse(readFileSync(new URL('./data/jobs.json', import.meta.url))));
      console.log('Seeded jobs');
    }
    app.listen(port, () => console.log(`API running on http://localhost:${port}`));
  })
  .catch(err => {
    console.error('MongoDB connection failed:', err.message);
    process.exit(1);
  });
