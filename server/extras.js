import { Router } from 'express';
import multer from 'multer';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { OAuth2Client } from 'google-auth-library';
import pdf from 'pdf-parse/lib/pdf-parse.js';
import mammoth from 'mammoth';
import { readFileSync } from 'fs';
import { User, Profile, Career, Job } from './models.js';
import { extractSkills } from './matching.js';
import { askAI } from './ai.js';
import { parseGrades } from './grading.js';

// Mounted BEFORE routes.js so /auth/google is not caught by /auth/:mode
const r = Router();
const SECRET = process.env.JWT_SECRET || 'dev-secret';
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const admins = (process.env.ADMIN_EMAILS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
const QUESTIONS = JSON.parse(readFileSync(new URL('./data/questions.json', import.meta.url)));
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
const gclient = new OAuth2Client();

const verify = req => jwt.verify((req.headers.authorization || '').replace('Bearer ', ''), SECRET).id;
const auth = (req, res, next) => {
  try { req.userId = verify(req); next(); }
  catch { res.status(401).json({ error: 'Please log in' }); }
};
const requireAdmin = wrap(async (req, res, next) => {
  try { req.userId = verify(req); } catch { return res.status(401).json({ error: 'Please log in' }); }
  const u = await User.findById(req.userId).lean();
  if (!u || !admins.includes(u.email)) return res.status(403).json({ error: 'Admins only' });
  next();
});

// Google sign-in: verifies the ID token from Google Identity Services
r.post('/auth/google', wrap(async (req, res) => {
  if (!process.env.GOOGLE_CLIENT_ID) return res.status(501).json({ error: 'Google sign-in is not configured on the server' });
  let payload;
  try {
    const ticket = await gclient.verifyIdToken({ idToken: req.body.credential, audience: process.env.GOOGLE_CLIENT_ID });
    payload = ticket.getPayload();
  } catch {
    return res.status(401).json({ error: 'Google sign-in could not be verified' });
  }
  const email = payload.email.toLowerCase();
  let user = await User.findOne({ email });
  if (!user) {
    user = await User.create({ name: payload.name, email, password: await bcrypt.hash(`${SECRET}-${Date.now()}-${Math.random()}`, 10) });
  }
  const hasProfile = !!(await Profile.findOne({ user: user._id }));
  res.json({ token: jwt.sign({ id: user._id }, SECRET, { expiresIn: '7d' }), hasProfile, name: user.name });
}));

// Resume upload: PDF or DOCX, parsed on the server
r.post('/profile/resume', auth, upload.single('resume'), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Attach a PDF or DOCX file' });
  const name = req.file.originalname.toLowerCase();
  let text;
  if (name.endsWith('.pdf')) text = (await pdf(req.file.buffer)).text;
  else if (name.endsWith('.docx')) text = (await mammoth.extractRawText({ buffer: req.file.buffer })).value;
  else return res.status(415).json({ error: 'Only PDF or DOCX files are supported' });
  res.json({ skills: extractSkills(text), characters: text.length });
}));

// Job matching from the jobs dataset
r.get('/jobs', auth, wrap(async (req, res) => {
  const profile = await Profile.findOne({ user: req.userId }).lean();
  if (!profile) return res.status(404).json({ error: 'Complete onboarding first' });
  const have = new Set(profile.skills);
  const jobs = await Job.find().lean();
  res.json(jobs.map(j => {
    const hit = j.skills.filter(s => have.has(s));
    return { ...j, fit: Math.round(100 * hit.length / j.skills.length), missing: j.skills.filter(s => !have.has(s)) };
  }).sort((a, b) => b.fit - a.fit).slice(0, 10));
}));

// Mock interview: questions, then keyword-based feedback
r.get('/interview/:slug', auth, (req, res) => {
  const qs = QUESTIONS[req.params.slug];
  if (!qs) return res.status(404).json({ error: 'No interview for this career yet' });
  res.json({ questions: qs.map(x => x.q) });
});

r.post('/interview/evaluate', auth, (req, res) => {
  const qs = QUESTIONS[req.body.slug];
  if (!qs) return res.status(404).json({ error: 'No interview for this career yet' });
  const items = qs.map((x, i) => {
    const a = String(req.body.answers?.[i] || '').toLowerCase();
    const hit = x.keywords.filter(k => a.includes(k));
    const missing = x.keywords.filter(k => !a.includes(k));
    return { score: Math.round(100 * hit.length / x.keywords.length), missing: a.length < 20 ? x.keywords.slice(0, 3) : missing };
  });
  const overall = Math.round(items.reduce((s, i) => s + i.score, 0) / items.length);
  res.json({ overall, items });
});

// Admin
// AI-graded interview (uses Gemini when configured; otherwise returns 503 and the client keeps keyword feedback)
r.post('/interview/ai-grade', auth, wrap(async (req, res) => {
  const qs = QUESTIONS[req.body.slug];
  if (!qs) return res.status(404).json({ error: 'No interview for this career yet' });
  const answers = qs.map((_, i) => String(req.body.answers?.[i] || '').slice(0, 1500));
  const prompt = 'You are a strict but fair interviewer. For each question, grade the answer from 0 to 100 and give one sentence of feedback. ' +
    'Reply ONLY with JSON in this shape: {"items":[{"score":number,"feedback":string}]}\n' +
    qs.map((x, i) => `Q${i + 1}: ${x.q}\nA${i + 1}: ${answers[i] || '(no answer)'}`).join('\n');
  const items = parseGrades(await askAI(prompt), qs.length);
  if (!items) return res.status(503).json({ error: 'AI grading is unavailable right now. Keyword feedback is still shown.' });
  const overall = Math.round(items.reduce((s, i) => s + i.score, 0) / items.length);
  res.json({ overall, items });
}));

r.get('/admin/stats', requireAdmin, wrap(async (req, res) => {
  const [users, profiles, careers, jobs] = await Promise.all([
    User.countDocuments(), Profile.countDocuments(), Career.find({}, { slug: 1, title: 1, _id: 0 }).lean(), Job.countDocuments()
  ]);
  res.json({ users, profiles, careers, jobs });
}));

r.post('/admin/careers', requireAdmin, wrap(async (req, res) => {
  const { slug, ...rest } = req.body;
  if (!slug) return res.status(400).json({ error: 'slug is required' });
  const career = await Career.findOneAndUpdate({ slug }, { slug, ...rest }, { upsert: true, new: true, runValidators: true });
  res.json(career);
}));

r.delete('/admin/careers/:slug', requireAdmin, wrap(async (req, res) => {
  await Career.deleteOne({ slug: req.params.slug });
  res.json({ ok: true });
}));

export default r;
