import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'fs';
import { extractSkills, scoreCareers, buildRoadmap } from '../matching.js';

const careers = JSON.parse(readFileSync(new URL('../data/careers.json', import.meta.url)));

test('extracts whole-word skills, including c++ and node.js', () => {
  const s = extractSkills('Built apps in JavaScript and React. Good communication. C++ and Node.js');
  for (const k of ['javascript', 'react', 'c++', 'node.js', 'communication']) assert.ok(s.includes(k), k);
  assert.ok(!extractSkills('good at things').includes('go'));
});

test('ranks full-stack first for a web developer profile', () => {
  const ranked = scoreCareers({ skills: ['javascript', 'react', 'node.js', 'mongodb', 'git'], interests: ['Building'] }, careers);
  assert.equal(ranked[0].slug, 'full-stack-developer');
  assert.ok(ranked[0].score > 50);
});

test('roadmap ends with a capstone step', () => {
  const steps = buildRoadmap('X', ['react', 'docker'], 5, []);
  assert.equal(steps.length, 3);
  assert.equal(steps.at(-1).skill, 'capstone');
});
