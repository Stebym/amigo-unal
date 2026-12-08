import assert from 'node:assert/strict';
import { generateSchedules, exportScheduleToICS } from '../js/kairos-engine.js';

// Build 20 candidate subjects (3 mandatory + 17 optional) with multiple groups and seats
const subjects = [];
for (let i = 0; i < 20; i++) {
  const dayA = i % 5;
  const dayB = (i + 2) % 5;
  const startA = 6 + ((i * 2) % 12);
  const startB = 8 + ((i * 2) % 10);
  subjects.push({
    code: `300${1000 + i}`,
    name: `Materia Prueba ${i + 1}`,
    credits: (i % 3) + 2, // 2, 3, or 4 credits
    required: i < 3,
    enabled: true,
    groups: [
      {
        id: `G1-${i}`,
        number: '1',
        teacher: `Prof A${i}`,
        cupos: i % 4 === 0 ? 0 : 10,
        sessions: [
          { day: dayA, start: `${startA}:00`, end: `${startA + 2}:00`, room: `Blq 21-10${i % 9}` },
          { day: dayB, start: `${startA}:00`, end: `${startA + 2}:00`, room: `Blq 21-10${i % 9}` },
        ],
      },
      {
        id: `G2-${i}`,
        number: '2',
        teacher: `Prof B${i}`,
        cupos: 15,
        sessions: [
          { day: (dayA + 1) % 5, start: `${startB}:00`, end: `${startB + 2}:00`, room: `Blq 43-20${i % 9}` },
        ],
      },
    ],
  });
}

const t0 = performance.now();
const res = generateSchedules(subjects, {
  onlyAvailableSeats: true,
  minCredits: 14,
  maxCredits: 20,
  minSubjects: 5,
  maxSubjects: 7,
  sortBy: 'gaps',
  maxResults: 100,
});
const elapsed = performance.now() - t0;

console.log(`Generated ${res.schedules.length} schedules (total pool ${res.totalFound}) from 20 subjects in ${elapsed.toFixed(1)} ms`);
assert.ok(res.schedules.length > 0, 'Should find valid combinations');
assert.ok(elapsed < 500, 'Should run fast (<500ms)');

// Verify no schedule includes any 0-cupo group and all meet credit constraints
for (const s of res.schedules) {
  assert.ok(s.stats.totalCredits >= 14 && s.stats.totalCredits <= 20);
  assert.ok(s.picks.length >= 5 && s.picks.length <= 7);
  for (const p of s.picks) {
    assert.ok(p.group.cupos > 0);
  }
}

const ics = exportScheduleToICS(res.schedules[0]);
assert.ok(ics.includes('BEGIN:VCALENDAR') && ics.includes('BEGIN:VEVENT'));
console.log('ALL KAIROS ENGINE TESTS PASSED!');
