import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import * as storage from './services/storage';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());

// API Routes
app.get('/api/jobs', async (req, res) => {
  try {
    const jobs = await storage.readJobs();
    
    // Auto-expire jobs older than 15 days
    const fifteenDaysAgo = Date.now() - (15 * 24 * 60 * 60 * 1000);
    const activeJobs = jobs.filter(job => job.postedAt > fifteenDaysAgo);
    
    // Sort by postedAt descending
    activeJobs.sort((a, b) => b.postedAt - a.postedAt);
    
    res.json(activeJobs);
  } catch (error) {
    console.error('Error fetching jobs:', error);
    res.status(500).json({ error: 'Failed to fetch jobs' });
  }
});

app.post('/api/jobs', async (req, res) => {
  try {
    const jobData = req.body;
    const id = Math.random().toString(36).substring(2, 11);
    const postedAt = Date.now();
    
    const newJob = {
      ...jobData,
      id,
      postedAt,
      views: 0
    };

    if (newJob.isUrgent) {
      newJob.urgentUntil = Date.now() + (24 * 60 * 60 * 1000);
    }

    await storage.addJob(newJob);
    res.status(201).json(newJob);
  } catch (error) {
    console.error('Error posting job:', error);
    res.status(500).json({ error: 'Failed to post job' });
  }
});

app.put('/api/jobs/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { email, ...updateData } = req.body;
    
    const jobs = await storage.readJobs();
    const job = jobs.find(j => j.id === id);
    
    if (!job) return res.status(404).json({ error: 'Job not found' });
    
    if (job.email !== email) {
      return res.status(403).json({ error: 'Unauthorized: Email mismatch' });
    }

    if (updateData.isUrgent && !job.isUrgent) {
      updateData.urgentUntil = Date.now() + (24 * 60 * 60 * 1000);
    }

    const updatedJob = await storage.updateJob(id, updateData);
    res.json(updatedJob);
  } catch (error) {
    console.error('Error updating job:', error);
    res.status(500).json({ error: 'Failed to update job' });
  }
});

app.delete('/api/jobs/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { email, adminKey } = req.body;
    
    const jobs = await storage.readJobs();
    const job = jobs.find(j => j.id === id);
    
    if (!job) return res.status(404).json({ error: 'Job not found' });
    
    const isAdmin = adminKey === 'saudi_admin_2025';
    
    if (!isAdmin && job.email !== email) {
      return res.status(403).json({ error: 'Unauthorized: Email mismatch' });
    }

    await storage.deleteJob(id);
    res.json({ message: 'Job deleted successfully' });
  } catch (error) {
    console.error('Error deleting job:', error);
    res.status(500).json({ error: 'Failed to delete job' });
  }
});

app.post('/api/jobs/:id/view', async (req, res) => {
  try {
    const { id } = req.params;
    await storage.incrementViews(id);
    res.json({ success: true });
  } catch (error) {
    console.error('Error incrementing views:', error);
    res.status(500).json({ error: 'Failed to increment views' });
  }
});

// Vite middleware for development
if (process.env.NODE_ENV !== 'production') {
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: 'spa',
  });
  app.use(vite.middlewares);
} else {
  app.use(express.static(path.join(__dirname, 'dist')));
  app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'dist', 'index.html'));
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
