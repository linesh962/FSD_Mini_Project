import mongoose from 'mongoose';
const { Schema, model } = mongoose;
const ref = { type: Schema.Types.ObjectId, ref: 'User', index: true };

export const User = model('User', new Schema({
  name: String,
  email: { type: String, unique: true, lowercase: true },
  password: String
}, { timestamps: true }));

export const Profile = model('Profile', new Schema({
  user: { ...ref, unique: true },
  education: String,
  experience: String,
  interests: [String],
  skills: [String],
  workStyle: { type: String, default: 'hybrid' },
  hoursPerWeek: { type: Number, default: 5 }
}, { timestamps: true }));

export const Career = model('Career', new Schema({
  slug: { type: String, unique: true },
  title: String,
  description: String,
  interests: [String],
  requiredSkills: [{ name: String, weight: Number }],
  salaryINR: String,
  outlook: String,
  courses: [{ title: String, provider: String, hours: Number, skill: String }]
}));

export const Roadmap = model('Roadmap', new Schema({
  user: { ...ref, unique: true },
  career: String,
  title: String,
  steps: [{ week: Number, title: String, skill: String, resource: String, done: { type: Boolean, default: false } }]
}, { timestamps: true }));

export const Message = model('Message', new Schema({
  user: ref,
  role: String,
  text: String
}, { timestamps: true }));

export const Job = model('Job', new Schema({
  title: String,
  company: String,
  location: String,
  skills: [String],
  link: String
}));
