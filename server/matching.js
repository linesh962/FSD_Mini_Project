export const SKILL_TAXONOMY = ['javascript', 'typescript', 'react', 'node.js', 'mongodb', 'sql', 'python', 'java',
  'c++', 'c#', 'css', 'html', 'git', 'docker', 'kubernetes', 'aws', 'linux', 'redis', 'rest api', 'figma', 'ui design',
  'machine learning', 'deep learning', 'tensorflow', 'pytorch', 'pandas', 'data analysis', 'statistics', 'tableau',
  'power bi', 'excel', 'communication', 'leadership', 'project management', 'agile', 'jira', 'writing', 'seo',
  'flutter', 'kotlin', 'swift', 'selenium'];

export const INTERESTS = ['Building', 'Analyzing', 'Designing', 'Helping', 'Creative', 'Leading', 'Research'];

const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Whole-word match so "go" does not match "good", and "c++" / "node.js" work
const skillRe = s => new RegExp(`(^|[^a-z0-9+#])${escapeRe(s)}($|[^a-z0-9+#])`, 'i');

export function extractSkills(text) {
  return SKILL_TAXONOMY.filter(s => skillRe(s).test(text));
}

// Explainable scoring: 70% weighted skill overlap, 30% interest overlap
export function scoreCareers(profile, careers) {
  const have = new Set((profile.skills || []).map(s => s.toLowerCase()));
  const ints = new Set(profile.interests || []);
  return careers.map(c => {
    const total = c.requiredSkills.reduce((a, s) => a + s.weight, 0) || 1;
    const matchedSkills = c.requiredSkills.filter(s => have.has(s.name));
    const got = matchedSkills.reduce((a, s) => a + s.weight, 0);
    const interestScore = c.interests.length ? c.interests.filter(i => ints.has(i)).length / c.interests.length : 0;
    const score = Math.round((0.7 * (got / total) + 0.3 * interestScore) * 100);
    const gaps = c.requiredSkills.filter(s => !have.has(s.name)).sort((a, b) => b.weight - a.weight).map(s => s.name);
    return {
      slug: c.slug, title: c.title, description: c.description, salaryINR: c.salaryINR, outlook: c.outlook,
      score, matched: matchedSkills.map(s => s.name), gaps, requiredSkills: c.requiredSkills
    };
  }).sort((a, b) => b.score - a.score);
}

export function buildRoadmap(title, gaps, hoursPerWeek = 5, courses = []) {
  const weeksPerSkill = hoursPerWeek >= 10 ? 1 : 2;
  const steps = [];
  let week = 1;
  for (const skill of gaps) {
    const course = courses.find(c => c.skill === skill);
    steps.push({
      week, title: `Learn ${skill}`, skill,
      resource: course ? `${course.title} (${course.provider}, ~${course.hours}h)` : `Official docs and a mini project on ${skill}`
    });
    week += weeksPerSkill;
  }
  steps.push({ week, title: `Build a capstone project for ${title}`, skill: 'capstone', resource: 'Publish on GitHub with a short write-up' });
  return steps;
}
