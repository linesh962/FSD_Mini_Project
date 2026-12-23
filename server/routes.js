import { Router } from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { User, Profile, Career, Roadmap, Message } from './models.js';
import { SKILL_TAXONOMY, INTERESTS, extractSkills, scoreCareers, buildRoadmap } from './matching.js';
import { askAI } from './ai.js';

const r = Router();
const SECRET = process.env.JWT_SECRET || 'dev-secret';
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const auth = (req, res, next) => {
  try {
    req.userId = jwt.verify((req.headers.authorization || '').replace('Bearer ', ''), SECRET).id;
    next();
  } catch {
    res.status(401).json({ error: 'Please log in' });
  }
};

r.get('/meta', (req, res) => res.json({ skills: SKILL_TAXONOMY, interests: INTERESTS }));

// Auth
r.post('/auth/:mode', wrap(async (req, res) => {
  const { mode } = req.params;
  const email = (req.body.email || '').toLowerCase().trim();
  const { name, password } = req.body;
  if (!email || !password || password.length < 6) {
    return res.status(400).json({ error: 'Email and a password of at least 6 characters are required' });
  }
  let user;
  if (mode === 'signup') {
    if (await User.findOne({ email })) return res.status(409).json({ error: 'Email already registered' });
    user = await User.create({ name, email, password: await bcrypt.hash(password, 10) });
  } else {
    user = await User.findOne({ email });
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ error: 'Wrong email or password' });
    }
  }
  const hasProfile = !!(await Profile.findOne({ user: user._id }));
  res.json({ token: jwt.sign({ id: user._id }, SECRET, { expiresIn: '7d' }), hasProfile, name: user.name });
}));

// Profile and resume-text skill detection
r.get('/profile', auth, wrap(async (req, res) => res.json(await Profile.findOne({ user: req.userId }))));

r.put('/profile', auth, wrap(async (req, res) => {
  const { education = '', experience = '', interests = [], skills = [], workStyle = 'hybrid', hoursPerWeek = 5 } = req.body;
  const profile = await Profile.findOneAndUpdate(
    { user: req.userId },
    { user: req.userId, education, experience, interests, skills: skills.map(s => s.toLowerCase()), workStyle, hoursPerWeek },
    { upsert: true, new: true }
  );
  res.json(profile);
}));

r.post('/profile/extract', auth, (req, res) => res.json({ skills: extractSkills(req.body.text || '') }));

// Dashboard: matches, roadmap, chat history in one call
r.get('/dashboard', auth, wrap(async (req, res) => {
  const profile = await Profile.findOne({ user: req.userId }).lean();
  if (!profile) return res.status(404).json({ error: 'Complete onboarding first' });
  const careers = await Career.find().lean();
  const recommendations = scoreCareers(profile, careers).slice(0, 6);
  const roadmap = await Roadmap.findOne({ user: req.userId }).lean();
  const messages = (await Message.find({ user: req.userId }).sort({ createdAt: -1 }).limit(30).lean()).reverse();
  res.json({ profile, recommendations, roadmap, messages });
}));

// Roadmap
r.post('/roadmap', auth, wrap(async (req, res) => {
  const profile = await Profile.findOne({ user: req.userId }).lean();
  const career = await Career.findOne({ slug: req.body.slug }).lean();
  if (!profile || !career) return res.status(400).json({ error: 'Invalid career or profile' });
  const scored = scoreCareers(profile, [career])[0];
  const steps = buildRoadmap(career.title, scored.gaps, profile.hoursPerWeek, career.courses);
  const roadmap = await Roadmap.findOneAndUpdate(
    { user: req.userId },
    { user: req.userId, career: career.slug, title: career.title, steps },
    { upsert: true, new: true }
  );
  res.json(roadmap);
}));

r.patch('/roadmap/step/:i', auth, wrap(async (req, res) => {
  const roadmap = await Roadmap.findOne({ user: req.userId });
  const step = roadmap?.steps[req.params.i];
  if (!step) return res.status(404).json({ error: 'Step not found' });
  step.done = !step.done;
  await roadmap.save();
  res.json(roadmap);
}));

// AI mentor
r.post('/chat', auth, wrap(async (req, res) => {
  const text = (req.body.message || '').slice(0, 1000).trim();
  if (!text) return res.status(400).json({ error: 'Message is empty' });
  const profile = await Profile.findOne({ user: req.userId }).lean();
  const roadmap = await Roadmap.findOne({ user: req.userId }).lean();
  const next = roadmap?.steps.find(s => !s.done);
  await Message.create({ user: req.userId, role: 'user', text });

  const context = `Skills: ${profile?.skills.join(', ') || 'none'}. Interests: ${profile?.interests.join(', ') || 'none'}. ` +
    `Target career: ${roadmap?.title || 'not chosen yet'}. Next roadmap step: ${next?.title || 'none'}.`;
  const answer = await askAI(`You are a friendly, practical career mentor for students and early professionals in India. ` +
    `Answer in under 120 words.\nUser context: ${context}\nQuestion: ${text}`) || fallbackAnswer(roadmap, next);
  const reply = await Message.create({ user: req.userId, role: 'assistant', text: answer });
  res.json(reply);
}));

function fallbackAnswer(roadmap, next) {
  if (!roadmap) return 'Pick a target career from your matches and I will build a roadmap for you. Then ask me anything about it.';
  if (next) return `Your next step is "${next.title}". Resource: ${next.resource}. Spend a focused block on it this week, then build a small project that uses it so the skill becomes proof, not just a line on your resume.`;
  return `You have finished every step for ${roadmap.title}. Update your resume with your projects, then apply to entry-level roles and practise explaining your projects out loud.`;
}

export default r;
