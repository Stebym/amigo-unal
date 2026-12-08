/**
 * Amigo UNAL - SIA Historia Académica Parser & UNAL Metrics Engine
 * 100% local in-browser parsing (no data leaves the user's device).
 * Supports UNAL SIA Portal de Servicios Académicos (V. 4.x+) for all Sedes.
 */

export const TYPOLOGY_LABELS = {
  'FUND. OBLIGATORIA': 'Fundamentación Obligatoria',
  'FUND. OPTATIVA': 'Fundamentación Optativa',
  'DISCIPLINAR OBLIGATORIA': 'Disciplinar Obligatoria',
  'DISCIPLINAR OPTATIVA': 'Disciplinar Optativa',
  'LIBRE ELECCIÓN': 'Libre Elección',
  'TRABAJO DE GRADO': 'Trabajo de Grado',
  'NIVELACIÓN': 'Nivelación',
};

export const TYPOLOGY_COLORS = {
  'FUND. OBLIGATORIA': '#1f4e79',
  'FUND. OPTATIVA': '#2d6870',
  'DISCIPLINAR OBLIGATORIA': '#214e34',
  'DISCIPLINAR OPTATIVA': '#5b3f6e',
  'LIBRE ELECCIÓN': '#8a5d10',
  'TRABAJO DE GRADO': '#8c3b4a',
  'NIVELACIÓN': '#59655e',
};

const KNOWN_TYPOLOGIES = [
  'DISCIPLINAR OBLIGATORIA',
  'DISCIPLINAR OPTATIVA',
  'FUND. OBLIGATORIA',
  'FUND. OPTATIVA',
  'LIBRE ELECCIÓN',
  'LIBRE ELECCION',
  'TRABAJO DE GRADO',
  'NIVELACIÓN',
  'NIVELACION',
  'COMPONENTE PROPEDÉUTICO',
  'COMPONENTE PROPEDEUTICO',
];

function normalizeTypology(raw) {
  const upper = (raw || '').trim().toUpperCase().replace(/\s+/g, ' ');
  if (upper === 'LIBRE ELECCION') return 'LIBRE ELECCIÓN';
  if (upper === 'NIVELACION') return 'NIVELACIÓN';
  return upper;
}

function parseNumber(val) {
  if (val === null || val === undefined) return null;
  const cleaned = String(val).trim().replace(',', '.');
  if (!cleaned || cleaned === '-' || cleaned === '--') return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

/**
 * Compares UNAL period codes chronologically, e.g. "2019-2S" < "2020-1S" < "2020-2S" < "2020-3S"
 */
export function comparePeriods(a, b) {
  const parseP = (p) => {
    const m = String(p || '').match(/(\d{4})\s*-\s*(\d+)/);
    if (!m) return [0, 0];
    return [parseInt(m[1], 10), parseInt(m[2], 10)];
  };
  const [ya, sa] = parseP(a);
  const [yb, sb] = parseP(b);
  if (ya !== yb) return ya - yb;
  return sa - sb;
}

/**
 * Extracts student plan metadata, courses, credit summary and computes
 * PA, PAPA, PAPI per semester according to Acuerdo 008 de 2008 (UNAL).
 */
export function parseSiaHistory(rawText) {
  if (!rawText || typeof rawText !== 'string' || rawText.trim().length < 40) {
    throw new Error('Pega el texto completo de tu Historia Académica del SIA (Ctrl+A y Ctrl+C).');
  }

  const text = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = text.split('\n').map((l) => l.trimEnd());

  // 1. Metadata: Plan, Facultad, Estado, SIA reported PA & PAPA
  const meta = {
    planCode: '',
    planName: '',
    facultad: '',
    histAcadId: '',
    estado: '',
    siaPA: null,
    siaPAPA: null,
    siaPeriod: '',
    avanceReportado: null,
    excedentes: 0,
    cancelados: 0,
    cupo: {
      adicionales: null,
      cupoCreditos: null,
      disponibles: null,
      dobleTitulacion: null,
    },
  };

  // Plan de estudios
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trim();
    if (/^Plan de estudios\b/i.test(l)) {
      // Next non-empty line usually has "3506 INGENIERÍA FÍSICA"
      for (let j = i + 1; j < Math.min(i + 6, lines.length); j++) {
        const cand = lines[j].trim();
        if (!cand) continue;
        const m = cand.match(/^(\d{3,5})\s+(.+)$/);
        if (m) {
          meta.planCode = m[1];
          meta.planName = m[2].trim();
          break;
        }
      }
    }
    if (/^Facultad:/i.test(l)) {
      meta.facultad = l.replace(/^Facultad:\s*/i, '').trim();
    }
    if (/^Hist\.\s*Acad\.:/i.test(l)) {
      const m = l.match(/Hist\.\s*Acad\.:\s*(\d+)\s*(.*)/i);
      if (m) {
        meta.histAcadId = m[1];
        meta.estado = m[2].replace(/^ESTADO\s*/i, '').trim() || m[2].trim();
      }
    }
    if (/Pregrado\s*-\s*Promedio acad[eé]mico/i.test(l) || /Posgrado\s*-\s*Promedio acad[eé]mico/i.test(l)) {
      if (i > 0) {
        const prev = lines[i - 1].trim();
        const m = prev.match(/(\d+[.,]\d+)/);
        if (m) meta.siaPA = parseNumber(m[1]);
      }
      if (i + 1 < lines.length && /\d{4}-\dS/i.test(lines[i + 1])) {
        meta.siaPeriod = lines[i + 1].trim();
      }
    }
    if (/P\.A\.P\.A/i.test(l)) {
      if (i > 0) {
        const prev = lines[i - 1].trim();
        const m = prev.match(/(\d+[.,]\d+)/);
        if (m) meta.siaPAPA = parseNumber(m[1]);
      }
    }
    if (/Porcentaje de Avance/i.test(l)) {
      const m = l.match(/(\d+[.,]\d+)\s*%?/);
      if (m) meta.avanceReportado = parseNumber(m[1]);
    }
    if (/Total Cr[eé]ditos Excedentes/i.test(l)) {
      const m = l.match(/(\d+)/);
      if (m) meta.excedentes = parseInt(m[1], 10);
    }
    if (/Total de Cr[eé]ditos Cancelados/i.test(l)) {
      const m = l.match(/(\d+)/);
      if (m) meta.cancelados = parseInt(m[1], 10);
    }
    if (/^Cr[eé]ditos adicionales/i.test(l)) {
      const m = l.match(/(\d+)/);
      if (m) meta.cupo.adicionales = parseInt(m[1], 10);
    }
    if (/^Cupo de cr[eé]ditos/i.test(l)) {
      const m = l.match(/(\d+)/);
      if (m) meta.cupo.cupoCreditos = parseInt(m[1], 10);
    }
    if (/^Cr[eé]ditos disponibles/i.test(l)) {
      const m = l.match(/(\d+)/);
      if (m) meta.cupo.disponibles = parseInt(m[1], 10);
    }
    if (/^Cr[eé]ditos de estudio doble titulaci[oó]n/i.test(l)) {
      const m = l.match(/(\d+)/);
      if (m) meta.cupo.dobleTitulacion = parseInt(m[1], 10);
    }
  }

  // 2. Parse Asignaturas
  // Format in SIA (Chrome/Edge Ctrl+A copy):
  // Line A: "FÍSICA MODERNA (1000018-M)\t3\tFUND. OBLIGATORIA\t2026-1S Ordinaria\t4.0"
  // Line B: "APROBADA" (or "REPROBADA" or "CURSANDO" / "ANULADA")
  // Also supports single-line formats where status is on the same line, or space-separated formats.
  const courses = [];
  const courseRegex = /^(.+?)\s*\(([A-Za-z0-9-]+)\)\s*[\t ]+(\d+)\s*[\t ]+(DISCIPLINAR OBLIGATORIA|DISCIPLINAR OPTATIVA|FUND\.\s*OBLIGATORIA|FUND\.\s*OPTATIVA|LIBRE ELECCI[OÓ]N|TRABAJO DE GRADO|NIVELACI[OÓ]N|COMPONENTE PROPED[EÉ]UTICO)\s*[\t ]+(\d{4}-\d[A-Za-z]*)(?:\s+([A-Za-zÁÉÍÓÚáéíóúÑñ]+))?(?:\s*[\t ]+(\d+[.,]\d+|[A-Z]{2}))?(?:\s+(APROBADA|REPROBADA|CURSANDO|INSCRITA|CANCELADA))?\s*$/i;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const m = line.match(courseRegex);
    if (!m) continue;

    const name = m[1].trim();
    const code = m[2].trim().toUpperCase();
    const credits = parseInt(m[3], 10);
    const typology = normalizeTypology(m[4]);
    const period = m[5].trim().toUpperCase();
    const modality = (m[6] || 'Ordinaria').trim();
    const rawGrade = m[7] ? m[7].trim() : '';
    let status = m[8] ? m[8].trim().toUpperCase() : '';

    if (!status && i + 1 < lines.length) {
      const next = lines[i + 1].trim().toUpperCase();
      if (/^(APROBADA|REPROBADA|CURSANDO|INSCRITA|CANCELADA|NO APROBADA)/.test(next)) {
        status = next.split(/\s+/)[0];
        if (next.startsWith('NO APROBADA')) status = 'REPROBADA';
      }
    }

    const grade = parseNumber(rawGrade);
    if (!status) {
      if (grade !== null) {
        status = grade >= 3.0 ? 'APROBADA' : 'REPROBADA';
      } else {
        status = 'APROBADA';
      }
    }

    courses.push({
      name,
      code,
      credits,
      typology,
      period,
      modality,
      grade,
      qualitative: grade === null ? (rawGrade || status) : null,
      status,
      passed: status === 'APROBADA',
      failed: status === 'REPROBADA',
    });
  }

  if (courses.length === 0) {
    throw new Error(
      'No se detectaron asignaturas en el texto pegado. Asegúrate de estar en "Mi historia académica" del SIA y presionar Ctrl+A y luego Ctrl+C.'
    );
  }

  // 3. Parse Resumen de créditos table
  const creditSummary = {};
  const summaryTotals = {};
  const summaryStart = lines.findIndex((l) => /Resumen de cr[eé]ditos/i.test(l));
  if (summaryStart !== -1) {
    for (let i = summaryStart; i < Math.min(summaryStart + 35, lines.length); i++) {
      const line = lines[i].trim();
      const rowMatch = line.match(
        /^(DISCIPLINAR OPTATIVA|DISCIPLINAR OBLIGATORIA|FUND\.\s*OBLIGATORIA|FUND\.\s*OPTATIVA|LIBRE ELECCI[OÓ]N|TRABAJO DE GRADO|NIVELACI[OÓ]N|TOTAL ESTUDIANTE|TOTAL)\s*[\t ]+(\d+)\s*[\t ]+(\d+)\s*[\t ]+(\d+)\s*[\t ]+(\d+)\s*[\t ]+(\d+)/i
      );
      if (rowMatch) {
        const key = normalizeTypology(rowMatch[1]);
        const entry = {
          exigidos: parseInt(rowMatch[2], 10),
          aprobados: parseInt(rowMatch[3], 10),
          pendientes: parseInt(rowMatch[4], 10),
          inscritos: parseInt(rowMatch[5], 10),
          cursados: parseInt(rowMatch[6], 10),
        };
        if (key === 'TOTAL' || key === 'TOTAL ESTUDIANTE') {
          summaryTotals[key] = entry;
        } else {
          creditSummary[key] = entry;
        }
      }
    }
  }

  // Fallback credit summary if table wasn't copied
  if (Object.keys(creditSummary).length === 0) {
    for (const c of courses) {
      if (!creditSummary[c.typology]) {
        creditSummary[c.typology] = { exigidos: 0, aprobados: 0, pendientes: 0, inscritos: 0, cursados: 0 };
      }
      creditSummary[c.typology].cursados += c.credits;
      if (c.passed) creditSummary[c.typology].aprobados += c.credits;
    }
  }

  // 4. Compute exact UNAL metrics (chronologically ordered)
  const metrics = computeAcademicMetrics(courses, meta, creditSummary, summaryTotals);

  return {
    meta,
    courses,
    creditSummary,
    summaryTotals,
    metrics,
  };
}

/**
 * Computes PAPA, PA, PAPI and full semester-by-semester timeline.
 * Also supports adding hypothetical future courses for simulation!
 */
export function computeAcademicMetrics(courses, meta = {}, creditSummary = {}, summaryTotals = {}) {
  // Sort chronologically
  const chronological = [...courses].sort((a, b) => comparePeriods(a.period, b.period));
  const periodsSet = [...new Set(chronological.map((c) => c.period))].sort(comparePeriods);

  // Track cumulative sums for PAPA (all numeric attempts)
  // and latest-grade map for PA (Acuerdo 008: last grade per subject code)
  let cumPapaWeighted = 0;
  let cumPapaCredits = 0;
  const latestByCode = new Map();

  const timeline = [];
  for (const period of periodsSet) {
    const periodCourses = chronological.filter((c) => c.period === period);
    let pWeighted = 0;
    let pNumericCredits = 0;
    let pTotalCredits = 0;
    let pPassedCredits = 0;
    let pFailedCredits = 0;

    for (const c of periodCourses) {
      pTotalCredits += c.credits;
      if (c.passed) pPassedCredits += c.credits;
      if (c.failed) pFailedCredits += c.credits;

      if (c.grade !== null && Number.isFinite(c.grade)) {
        pWeighted += c.grade * c.credits;
        pNumericCredits += c.credits;
        cumPapaWeighted += c.grade * c.credits;
        cumPapaCredits += c.credits;

        // For PA (Promedio Académico): latest grade of each subject
        latestByCode.set(c.code, { grade: c.grade, credits: c.credits, passed: c.passed, name: c.name });
      }
    }

    // Compute cumulative PA at this period
    let paWeighted = 0;
    let paCredits = 0;
    for (const entry of latestByCode.values()) {
      paWeighted += entry.grade * entry.credits;
      paCredits += entry.credits;
    }

    const papi = pNumericCredits > 0 ? pWeighted / pNumericCredits : null;
    const papa = cumPapaCredits > 0 ? cumPapaWeighted / cumPapaCredits : null;
    const pa = paCredits > 0 ? paWeighted / paCredits : null;

    timeline.push({
      period,
      coursesCount: periodCourses.length,
      totalCredits: pTotalCredits,
      numericCredits: pNumericCredits,
      passedCredits: pPassedCredits,
      failedCredits: pFailedCredits,
      papi: papi !== null ? Number(papi.toFixed(3)) : null,
      papa: papa !== null ? Number(papa.toFixed(3)) : null,
      pa: pa !== null ? Number(pa.toFixed(3)) : null,
      courses: periodCourses,
    });
  }

  const lastPoint = timeline[timeline.length - 1] || null;

  // Overall totals
  const approvedCourses = courses.filter((c) => c.passed);
  const failedCourses = courses.filter((c) => c.failed);
  const gradedCourses = courses.filter((c) => c.grade !== null);

  let paWeightedTotal = 0;
  let paCreditsTotal = 0;
  for (const entry of latestByCode.values()) {
    paWeightedTotal += entry.grade * entry.credits;
    paCreditsTotal += entry.credits;
  }

  // Progress %
  const totalExigidos = summaryTotals['TOTAL']?.exigidos || 0;
  const totalAprobados = summaryTotals['TOTAL']?.aprobados || approvedCourses.reduce((s, c) => s + c.credits, 0);
  const totalPendientes = summaryTotals['TOTAL']?.pendientes ?? Math.max(0, totalExigidos - totalAprobados);
  const avanceCalculado =
    meta.avanceReportado !== null
      ? meta.avanceReportado
      : totalExigidos > 0
      ? Number(((totalAprobados / totalExigidos) * 100).toFixed(1))
      : 0;

  // Grade distribution buckets
  const gradeDistribution = {
    '0.0 - 2.9': 0,
    '3.0 - 3.4': 0,
    '3.5 - 3.9': 0,
    '4.0 - 4.4': 0,
    '4.5 - 5.0': 0,
  };
  for (const c of gradedCourses) {
    if (c.grade < 3.0) gradeDistribution['0.0 - 2.9']++;
    else if (c.grade < 3.5) gradeDistribution['3.0 - 3.4']++;
    else if (c.grade < 4.0) gradeDistribution['3.5 - 3.9']++;
    else if (c.grade < 4.5) gradeDistribution['4.0 - 4.4']++;
    else gradeDistribution['4.5 - 5.0']++;
  }

  // Unique approved codes (useful for prereq graph)
  const approvedCodes = new Set(approvedCourses.map((c) => c.code));
  const bestCourse = gradedCourses.reduce((best, c) => (!best || c.grade > best.grade ? c : best), null);
  const worstCourse = gradedCourses.reduce((worst, c) => (!worst || c.grade < worst.grade ? c : worst), null);

  return {
    papa: cumPapaCredits > 0 ? cumPapaWeighted / cumPapaCredits : 0,
    papaWeighted: cumPapaWeighted,
    papaCredits: cumPapaCredits,
    pa: paCreditsTotal > 0 ? paWeightedTotal / paCreditsTotal : 0,
    paWeighted: paWeightedTotal,
    paCredits: paCreditsTotal,
    lastPapi: lastPoint?.papi ?? 0,
    lastPeriod: lastPoint?.period ?? meta.siaPeriod ?? '',
    totalPeriods: periodsSet.length,
    totalCourses: courses.length,
    approvedCount: approvedCourses.length,
    failedCount: failedCourses.length,
    totalExigidos,
    totalAprobados,
    totalPendientes,
    avancePct: avanceCalculado,
    timeline,
    gradeDistribution,
    approvedCodes: [...approvedCodes],
    bestCourse,
    worstCourse,
    latestByCode: Object.fromEntries(latestByCode),
  };
}

/**
 * Simulates adding hypothetical upcoming courses (with credits, projected grade,
 * and optional existing code if retaking a subject) to see projected PAPA, PA, and PAPI.
 */
export function simulateSemester(parsedData, hypotheticalCourses) {
  const valid = (hypotheticalCourses || []).filter(
    (c) => Number(c.credits) > 0 && Number.isFinite(Number(c.grade))
  );
  const m = parsedData.metrics;

  // Projected PAPI (for the simulated semester alone)
  let simWeighted = 0;
  let simCredits = 0;
  for (const c of valid) {
    simWeighted += Number(c.grade) * Number(c.credits);
    simCredits += Number(c.credits);
  }
  const projectedPapi = simCredits > 0 ? simWeighted / simCredits : m.lastPapi;

  // Projected PAPA (always adds all new weighted credits)
  const newPapaWeighted = m.papaWeighted + simWeighted;
  const newPapaCredits = m.papaCredits + simCredits;
  const projectedPapa = newPapaCredits > 0 ? newPapaWeighted / newPapaCredits : m.papa;

  // Projected PA (if retaking an existing code, replaces that code's grade)
  const latestMap = new Map(Object.entries(m.latestByCode || {}));
  valid.forEach((c, idx) => {
    const code = (c.code || `SIM-${idx + 1}`).trim().toUpperCase();
    latestMap.set(code, {
      grade: Number(c.grade),
      credits: Number(c.credits),
      passed: Number(c.grade) >= 3.0,
      name: c.name || `Materia ${idx + 1}`,
    });
  });

  let newPaWeighted = 0;
  let newPaCredits = 0;
  for (const entry of latestMap.values()) {
    newPaWeighted += entry.grade * entry.credits;
    newPaCredits += entry.credits;
  }
  const projectedPa = newPaCredits > 0 ? newPaWeighted / newPaCredits : m.pa;

  return {
    simCredits,
    projectedPapi,
    projectedPapa,
    projectedPa,
    deltaPapa: projectedPapa - m.papa,
    deltaPa: projectedPa - m.pa,
  };
}

/**
 * Computes graduation ceilings (max & min achievable PAPA and PA)
 * given the student's remaining pending credits, accounting for unpassed
 * failed subjects whose grade gets replaced in PA upon retaking.
 */
export function computeGraduationProjections(parsedData, extraCredits = 0) {
  const m = parsedData.metrics;
  const pending = Math.max(0, Number(m.totalPendientes || 0)) + Math.max(0, Number(extraCredits || 0));

  // Unpassed failed subjects currently dragging down PA (will be replaced if retaken)
  let unpassedFailedCredits = 0;
  let unpassedFailedWeighted = 0;
  for (const entry of Object.values(m.latestByCode || {})) {
    if (!entry.passed && Number.isFinite(entry.grade)) {
      unpassedFailedCredits += entry.credits;
      unpassedFailedWeighted += entry.grade * entry.credits;
    }
  }

  const projectAtGrade = (avgGrade) => {
    if (pending <= 0) {
      return { papa: m.papa, pa: m.pa };
    }
    // PAPA: all pending credits add to numerator and denominator
    const papa = (m.papaWeighted + avgGrade * pending) / (m.papaCredits + pending);

    // PA: retaking currently unpassed failed subjects replaces their old failed grade
    const replacedCredits = Math.min(pending, unpassedFailedCredits);
    const replacedOldWeighted =
      unpassedFailedCredits > 0 ? unpassedFailedWeighted * (replacedCredits / unpassedFailedCredits) : 0;
    const newUniqueCredits = pending - replacedCredits;
    const paDenom = m.paCredits + newUniqueCredits;
    const paNum = m.paWeighted - replacedOldWeighted + avgGrade * pending;
    const pa = paDenom > 0 ? paNum / paDenom : m.pa;

    return { papa, pa };
  };

  const at50 = projectAtGrade(5.0);
  const at45 = projectAtGrade(4.5);
  const at40 = projectAtGrade(4.0);
  const at35 = projectAtGrade(3.5);
  const at30 = projectAtGrade(3.0);

  return {
    pendingCredits: pending,
    unpassedFailedCredits,
    maxPapa: at50.papa,
    minPapa: at30.papa,
    maxPa: at50.pa,
    minPa: at30.pa,
    scenarios: [
      { label: 'Todo en 5.0 (techo)', grade: 5.0, papa: at50.papa, pa: at50.pa },
      { label: 'Promedio 4.5', grade: 4.5, papa: at45.papa, pa: at45.pa },
      { label: 'Promedio 4.0', grade: 4.0, papa: at40.papa, pa: at40.pa },
      { label: 'Promedio 3.5', grade: 3.5, papa: at35.papa, pa: at35.pa },
      { label: 'Aprobando en 3.0 (piso)', grade: 3.0, papa: at30.papa, pa: at30.pa },
    ],
  };
}

/**
 * Computes what average grade is needed across remaining pending credits
 * to finish with a target PAPA and a target PA.
 */
export function computeRequiredAverageForTarget(parsedData, targetGrade) {
  const m = parsedData.metrics;
  const target = Number(targetGrade);
  const pending = Math.max(0, Number(m.totalPendientes || 0));

  if (pending <= 0 || !Number.isFinite(target)) {
    return { pending: 0, reqForPapa: null, reqForPa: null };
  }

  // Required avg on pending credits for target PAPA
  const reqForPapa = (target * (m.papaCredits + pending) - m.papaWeighted) / pending;

  // Required avg on pending credits for target PA (accounting for replaced failed subjects)
  let unpassedFailedCredits = 0;
  let unpassedFailedWeighted = 0;
  for (const entry of Object.values(m.latestByCode || {})) {
    if (!entry.passed && Number.isFinite(entry.grade)) {
      unpassedFailedCredits += entry.credits;
      unpassedFailedWeighted += entry.grade * entry.credits;
    }
  }
  const replacedCredits = Math.min(pending, unpassedFailedCredits);
  const replacedOldWeighted =
    unpassedFailedCredits > 0 ? unpassedFailedWeighted * (replacedCredits / unpassedFailedCredits) : 0;
  const newUniqueCredits = pending - replacedCredits;
  const paDenom = m.paCredits + newUniqueCredits;
  const reqForPa = (target * paDenom - (m.paWeighted - replacedOldWeighted)) / pending;

  return {
    pending,
    reqForPapa,
    reqForPa,
    papaPossible: reqForPapa <= 5.0,
    paPossible: reqForPa <= 5.0,
    papaAlreadyMet: reqForPapa <= 3.0,
    paAlreadyMet: reqForPa <= 3.0,
  };
}
