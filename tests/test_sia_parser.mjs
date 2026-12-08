import assert from 'node:assert/strict';
import {
  parseSiaHistory,
  simulateSemester,
  computeGraduationProjections,
  computeRequiredAverageForTarget,
} from '../js/sia-parser.js';

// Synthetic anonymized UNAL Sede Medellín SIA Historia Académica fixture
const SYNTHETIC_SIA_TEXT = `
Logo UniversidadPortal de Servicios Académicos
Plan de estudios\t
3506 INGENIERÍA FÍSICA
INGENIERÍA FÍSICA
Facultad: FACULTAD DE CIENCIAS
Hist. Acad.: 9999ESTADO ABIERTO
Resumen
4.0 (Acumulado)
Pregrado - Promedio académico
2026-1S
3.7 (Acumulado)
Pregrado - P.A.P.A
2026-1S
Asignaturas
CÁLCULO DIFERENCIAL (1000004-M)\t4\tFUND. OBLIGATORIA\t2024-1S Ordinaria\t4.5
APROBADA
ÁLGEBRA LINEAL (1000003-M)\t4\tFUND. OBLIGATORIA\t2024-1S Ordinaria\t3.5
APROBADA
INGLÉS I (1000044-M)\t3\tNIVELACIÓN\t2024-1S Ordinaria\t
APROBADA
ECUACIONES DIFERENCIALES (1000007-M)\t4\tFUND. OBLIGATORIA\t2024-2S Ordinaria\t1.5
REPROBADA
CÁLCULO INTEGRAL (1000005-M)\t4\tFUND. OBLIGATORIA\t2024-2S Ordinaria\t4.0
APROBADA
ECUACIONES DIFERENCIALES (1000007-M)\t4\tFUND. OBLIGATORIA\t2025-1S Ordinaria\t3.8
APROBADA
FÍSICA MODERNA (1000018-M)\t3\tFUND. OBLIGATORIA\t2026-1S Ordinaria\t4.2
APROBADA
TALLER V-ELECTRÓNICA DIGITAL Y MICROCONTROLADORES (3006876)\t5\tDISCIPLINAR OBLIGATORIA\t2026-1S Ordinaria\t4.4
APROBADA
Cátedra Nacional de Inducción (1000089-M)\t2\tLIBRE ELECCIÓN\t2024-1S Ordinaria\t
APROBADA

Resumen de créditos
FUND. OBLIGATORIA\t63\t19\t44\t0\t23
DISCIPLINAR OBLIGATORIA\t47\t5\t42\t0\t5
LIBRE ELECCIÓN\t36\t2\t34\t0\t2
TRABAJO DE GRADO\t6\t0\t6\t0\t0
TOTAL\t173\t26\t147\t0\t30
NIVELACIÓN\t20\t3\t17\t0\t3
TOTAL ESTUDIANTE\t193\t29\t164\t0\t33
Porcentaje de Avance15,0%
`;

const parsed = parseSiaHistory(SYNTHETIC_SIA_TEXT);
console.log('Plan:', parsed.meta.planCode, parsed.meta.planName);
console.log('Courses parsed:', parsed.courses.length);
console.log('Computed PAPA:', parsed.metrics.papa.toFixed(3));
console.log('Computed PA:', parsed.metrics.pa.toFixed(3));
console.log('Last PAPI:', parsed.metrics.lastPapi, 'Period:', parsed.metrics.lastPeriod);

assert.equal(parsed.meta.planCode, '3506');
assert.equal(parsed.courses.length, 9);
// PAPA = (4*4.5 + 4*3.5 + 4*1.5 + 4*4.0 + 4*3.8 + 3*4.2 + 5*4.4) / 28 = 103.8 / 28 = 3.707
assert.equal(Number(parsed.metrics.papa.toFixed(2)), 3.71);
// PA replaces failed 1.5 with latest 3.8 for 1000007-M => (103.8 - 6.0) / 24 = 97.8 / 24 = 4.075
assert.equal(Number(parsed.metrics.pa.toFixed(2)), 4.08);
// Last PAPI (2026-1S) = (3*4.2 + 5*4.4) / 8 = 34.6 / 8 = 4.325
assert.equal(Number(parsed.metrics.lastPapi.toFixed(3)), 4.325);
assert.equal(parsed.metrics.avancePct, 15.0);

const sim = simulateSemester(parsed, [
  { code: '3006877', name: 'Taller VI', credits: 5, grade: 4.8 },
]);
assert.ok(sim.projectedPapa > parsed.metrics.papa);
assert.ok(sim.projectedPa > parsed.metrics.pa);

const proj = computeGraduationProjections(parsed);
assert.equal(proj.pendingCredits, 147);
assert.ok(proj.maxPapa > parsed.metrics.papa && proj.maxPapa <= 5.0);
assert.ok(proj.maxPa > parsed.metrics.pa && proj.maxPa <= 5.0);
assert.ok(proj.minPapa < proj.maxPapa);

const req = computeRequiredAverageForTarget(parsed, 4.2);
assert.equal(req.pending, 147);
assert.ok(req.reqForPapa > 3.0 && req.reqForPapa <= 5.0);
assert.ok(req.papaPossible);
console.log('Graduation max PAPA:', proj.maxPapa.toFixed(2), 'max PA:', proj.maxPa.toFixed(2));
console.log('ALL ANONYMIZED SIA PARSER TESTS PASSED!');
