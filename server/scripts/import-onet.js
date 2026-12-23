// Imports occupations and skill importance from the O*NET text database.
// 1. Download the "Text" database from https://www.onetcenter.org/database.html and unzip it.
// 2. Run: node scripts/import-onet.js <unzipped-folder> [--dry-run] [--titles "Software Developers,Data Scientists"]
// Output: upserts careers into MongoDB (unless --dry-run) and writes data/onet-careers.json.
import 'dotenv/config';
import mongoose from 'mongoose';
import { readFileSync, existsSync, writeFileSync } from 'fs';
import { join } from 'path';
import { Career } from '../models.js';

const args = process.argv.slice(2);
const dir = args[0];
const dry = args.includes('--dry-run');
const titleArg = args.indexOf('--titles');
const DEFAULT_TITLES = ['Software Developers', 'Data Scientists', 'Web Developers', 'Web and Digital Interface Designers',
  'Market Research Analysts and Marketing Specialists', 'Project Management Specialists', 'Information Security Analysts',
  'Network and Computer Systems Administrators', 'Database Administrators', 'Computer Systems Analysts'];
const TITLES = titleArg > -1 ? args[titleArg + 1].split(',').map(s => s.trim()) : DEFAULT_TITLES;

if (!dir || !existsSync(join(dir, 'Occupation Data.txt'))) {
  console.error('Pass the unzipped O*NET text folder (it must contain "Occupation Data.txt").');
  process.exit(1);
}

const readTsv = file => {
  const [head, ...lines] = readFileSync(join(dir, file), 'utf8').split(/\r?\n/).filter(Boolean).map(l => l.split('\t'));
  return lines.map(l => Object.fromEntries(head.map((h, i) => [h, l[i]])));
};

const slugify = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
const occupations = readTsv('Occupation Data.txt');
const importance = readTsv('Skills.txt').filter(r => r['Scale ID'] === 'IM');

const careers = [];
for (const title of TITLES) {
  const occ = occupations.find(o => o.Title === title);
  if (!occ) { console.warn(`Not found in O*NET: ${title}`); continue; }
  const top = importance
    .filter(r => r['O*NET-SOC Code'] === occ['O*NET-SOC Code'])
    .sort((a, b) => Number(b['Data Value']) - Number(a['Data Value']))
    .slice(0, 8);
  careers.push({
    slug: slugify(title),
    title,
    description: occ.Description,
    interests: [],
    // O*NET importance is on a 1-5 scale; map to 2-10 for our weights
    requiredSkills: top.map(r => ({
      name: r['Element Name'].toLowerCase(),
      weight: Math.max(2, Math.round(Number(r['Data Value']) * 2))
    })),
    salaryINR: 'n/a',
    outlook: 'See O*NET Bright Outlook data',
    courses: []
  });
}

writeFileSync(new URL('../data/onet-careers.json', import.meta.url), JSON.stringify(careers, null, 2));
console.log(`Prepared ${careers.length} occupations from O*NET`);

if (dry) {
  console.log(JSON.stringify(careers.slice(0, 1), null, 2));
  process.exit(0);
}

await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/careerai');
for (const c of careers) {
  await Career.findOneAndUpdate({ slug: c.slug }, c, { upsert: true });
}
console.log('Imported into MongoDB');
await mongoose.disconnect();
