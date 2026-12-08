/**
 * Amigo UNAL - Motor Combinatorio de Horarios estilo Kairos
 * Soporta hasta 20 materias cargadas simultáneamente, detección de cruces
 * por máscaras de bits (7 días x 32 bloques de 30 min: 06:00 a 22:00),
 * filtros de cupos, franjas bloqueadas, materias obligatorias/opcionales,
 * rango de créditos y ranking inteligente.
 */

export const DAYS = [
  { id: 0, key: 'LUNES', short: 'Lun', ics: 'MO' },
  { id: 1, key: 'MARTES', short: 'Mar', ics: 'TU' },
  { id: 2, key: 'MIERCOLES', short: 'Mié', ics: 'WE' },
  { id: 3, key: 'JUEVES', short: 'Jue', ics: 'TH' },
  { id: 4, key: 'VIERNES', short: 'Vie', ics: 'FR' },
  { id: 5, key: 'SABADO', short: 'Sáb', ics: 'SA' },
  { id: 6, key: 'DOMINGO', short: 'Dom', ics: 'SU' },
];

export const HOUR_START = 6;  // 06:00
export const HOUR_END = 22;   // 22:00
export const MAX_SUBJECTS = 20;

export const KAIROS_PALETTE = [
  { bg: '#2563eb', soft: 'rgba(37, 99, 235, 0.22)', border: '#60a5fa', text: '#eff6ff' },
  { bg: '#059669', soft: 'rgba(5, 150, 105, 0.22)', border: '#34d399', text: '#ecfdf5' },
  { bg: '#7c3aed', soft: 'rgba(124, 58, 237, 0.22)', border: '#a78bfa', text: '#f5f3ff' },
  { bg: '#d97706', soft: 'rgba(217, 119, 6, 0.22)', border: '#fbbf24', text: '#fffbeb' },
  { bg: '#db2777', soft: 'rgba(219, 39, 119, 0.22)', border: '#f472b6', text: '#fdf2f8' },
  { bg: '#0891b2', soft: 'rgba(8, 145, 178, 0.22)', border: '#22d3ee', text: '#ecfeff' },
  { bg: '#dc2626', soft: 'rgba(220, 38, 38, 0.22)', border: '#f87171', text: '#fef2f2' },
  { bg: '#4f46e5', soft: 'rgba(79, 70, 229, 0.22)', border: '#818cf8', text: '#eef2ff' },
  { bg: '#65a30d', soft: 'rgba(101, 163, 13, 0.22)', border: '#a3e635', text: '#f7fee7' },
  { bg: '#0d9488', soft: 'rgba(13, 148, 136, 0.22)', border: '#2dd4bf', text: '#f0fdfa' },
  { bg: '#ea580c', soft: 'rgba(234, 88, 12, 0.22)', border: '#fb923c', text: '#fff7ed' },
  { bg: '#9333ea', soft: 'rgba(147, 51, 234, 0.22)', border: '#c084fc', text: '#faf5ff' },
];

export function normalizeDayIndex(dayStr) {
  const s = String(dayStr || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase();
  if (s.startsWith('LUN') || s === 'L' || s === 'MON') return 0;
  if (s.startsWith('MAR') || s === 'M' || s === 'TUE') return 1;
  if (s.startsWith('MIE') || s === 'W' || s === 'X' || s === 'WED') return 2;
  if (s.startsWith('JUE') || s === 'J' || s === 'THU') return 3;
  if (s.startsWith('VIE') || s === 'V' || s === 'FRI') return 4;
  if (s.startsWith('SAB') || s === 'S' || s === 'SAT') return 5;
  if (s.startsWith('DOM') || s === 'D' || s === 'SUN') return 6;
  return -1;
}

/**
 * Converts "HH:MM" or numeric hour (e.g. 8, "08:00", "14:30") to 30-min slot index from 06:00.
 * Slot 0 = 06:00, Slot 1 = 06:30, ..., Slot 32 = 22:00.
 */
export function timeToSlot(val) {
  if (typeof val === 'number') {
    return Math.max(0, Math.min(32, Math.round((val - HOUR_START) * 2)));
  }
  const m = String(val || '').trim().match(/(\d{1,2})(?::(\d{2}))?/);
  if (!m) return 0;
  const h = parseInt(m[1], 10);
  const min = m[2] ? parseInt(m[2], 10) : 0;
  const totalHalfHours = (h - HOUR_START) * 2 + Math.round(min / 30);
  return Math.max(0, Math.min(32, totalHalfHours));
}

export function formatHour(hourOrStr) {
  if (typeof hourOrStr === 'string' && hourOrStr.includes(':')) return hourOrStr.slice(0, 5);
  const n = Number(hourOrStr);
  const h = Math.floor(n);
  const m = Math.round((n - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Builds a 7-element bitmask (Int32Array) representing occupied 30-min slots per day.
 */
export function buildGroupMask(sessions) {
  const mask = new Int32Array(7);
  for (const ses of sessions || []) {
    const dayIdx = typeof ses.day === 'number' ? ses.day : normalizeDayIndex(ses.day);
    if (dayIdx < 0 || dayIdx > 6) continue;
    const startSlot = timeToSlot(ses.start);
    const endSlot = timeToSlot(ses.end);
    for (let slot = startSlot; slot < endSlot && slot < 32; slot++) {
      mask[dayIdx] |= (1 << slot);
    }
  }
  return mask;
}

/**
 * Builds a 7-element bitmask from a Set of blocked keys like "0-6" (dayIdx-hour).
 */
export function buildBlockedMask(blockedCells) {
  const mask = new Int32Array(7);
  if (!blockedCells) return mask;
  for (const key of blockedCells) {
    const [dStr, hStr] = String(key).split('-');
    const d = parseInt(dStr, 10);
    const h = parseInt(hStr, 10);
    if (d >= 0 && d <= 6 && h >= HOUR_START && h < HOUR_END) {
      const slot = (h - HOUR_START) * 2;
      mask[d] |= (1 << slot) | (1 << (slot + 1));
    }
  }
  return mask;
}

export function masksConflict(a, b) {
  return (
    (a[0] & b[0]) !== 0 ||
    (a[1] & b[1]) !== 0 ||
    (a[2] & b[2]) !== 0 ||
    (a[3] & b[3]) !== 0 ||
    (a[4] & b[4]) !== 0 ||
    (a[5] & b[5]) !== 0 ||
    (a[6] & b[6]) !== 0
  );
}

function mergeMasksInto(target, add) {
  const out = new Int32Array(7);
  for (let i = 0; i < 7; i++) out[i] = target[i] | add[i];
  return out;
}

/**
 * Evaluates quality metrics of a valid schedule combination for smart sorting.
 */
export function evaluateSchedule(picks, combinedMask) {
  let daysUsed = 0;
  let totalGapHalfHours = 0;
  let earliestSlot = 32;
  let latestSlot = 0;
  let totalCredits = 0;
  let minCupos = Infinity;
  let totalCupos = 0;
  let groupsWithCupos = 0;

  for (let d = 0; d < 7; d++) {
    const m = combinedMask[d];
    if (m === 0) continue;
    daysUsed++;
    let first = -1;
    let last = -1;
    let occupied = 0;
    for (let s = 0; s < 32; s++) {
      if ((m & (1 << s)) !== 0) {
        if (first === -1) first = s;
        last = s;
        occupied++;
      }
    }
    if (first !== -1) {
      if (first < earliestSlot) earliestSlot = first;
      if (last + 1 > latestSlot) latestSlot = last + 1;
      const span = last - first + 1;
      totalGapHalfHours += span - occupied;
    }
  }

  for (const p of picks) {
    totalCredits += Number(p.subject.credits || 0);
    const cupos = typeof p.group.cupos === 'number' ? p.group.cupos : null;
    if (cupos !== null) {
      if (cupos < minCupos) minCupos = cupos;
      totalCupos += cupos;
      groupsWithCupos++;
    }
  }

  return {
    daysUsed,
    gapHours: Number((totalGapHalfHours / 2).toFixed(1)),
    earliestHour: earliestSlot < 32 ? HOUR_START + earliestSlot / 2 : 0,
    latestHour: latestSlot > 0 ? HOUR_START + latestSlot / 2 : 0,
    totalCredits,
    subjectCount: picks.length,
    minCupos: minCupos === Infinity ? null : minCupos,
    avgCupos: groupsWithCupos > 0 ? Math.round(totalCupos / groupsWithCupos) : null,
  };
}

/**
 * Main Kairos Combinatorial Solver.
 *
 * @param {Array} subjects - Up to 20 subjects, each:
 *   { code, name, credits, required: boolean, enabled: boolean, groups: [{ id, number, teacher, cupos, sessions: [{day, start, end, room}], disabled?: boolean }] }
 * @param {Object} options:
 *   - onlyAvailableSeats: boolean (filter cupos > 0)
 *   - blockedCells: Set<string> ("dayIdx-hour")
 *   - minCredits: number (optional)
 *   - maxCredits: number (optional)
 *   - minSubjects: number (optional)
 *   - maxSubjects: number (optional)
 *   - sortBy: 'gaps' | 'days' | 'cupos' | 'late_start' | 'early_end' | 'credits_desc'
 *   - maxResults: number (default 300)
 *   - maxNodes: number (safety cap for backtracking, default 120000)
 */
export function generateSchedules(subjects, options = {}) {
  const {
    onlyAvailableSeats = false,
    blockedCells = new Set(),
    minCredits = 0,
    maxCredits = 999,
    minSubjects = 0,
    maxSubjects = MAX_SUBJECTS,
    sortBy = 'gaps',
    maxResults = 300,
    maxNodes = 120000,
  } = options;

  const activeSubjects = (subjects || [])
    .filter((s) => s.enabled !== false)
    .slice(0, MAX_SUBJECTS);

  if (activeSubjects.length === 0) {
    return { schedules: [], diagnostics: { reason: 'empty', blockedSubjects: [] }, truncated: false };
  }

  const blockedMask = buildBlockedMask(blockedCells);
  const blockedSubjects = [];

  // Preprocess each subject's eligible groups with bitmasks
  const prepared = activeSubjects.map((sub, originalIdx) => {
    const validGroups = [];
    for (const g of sub.groups || []) {
      if (g.disabled) continue;
      if (onlyAvailableSeats && typeof g.cupos === 'number' && g.cupos <= 0) continue;
      const mask = buildGroupMask(g.sessions);
      if (masksConflict(mask, blockedMask)) continue;
      validGroups.push({ group: g, mask });
    }
    if (validGroups.length === 0) {
      blockedSubjects.push({ code: sub.code, name: sub.name, required: sub.required !== false });
    }
    return {
      subject: sub,
      colorIndex: originalIdx % KAIROS_PALETTE.length,
      required: sub.required !== false,
      credits: Number(sub.credits || 0),
      validGroups,
    };
  });

  // Check if any required subject has 0 valid groups
  const missingRequired = prepared.filter((p) => p.required && p.validGroups.length === 0);
  if (missingRequired.length > 0) {
    return {
      schedules: [],
      diagnostics: {
        reason: 'no_valid_groups',
        blockedSubjects: missingRequired.map((m) => ({
          code: m.subject.code,
          name: m.subject.name,
          required: true,
        })),
      },
      truncated: false,
    };
  }

  // Split mandatory vs optional, and order by MRV (fewest valid groups first) for speed!
  const requiredList = prepared
    .filter((p) => p.required)
    .sort((a, b) => a.validGroups.length - b.validGroups.length);

  const optionalList = prepared
    .filter((p) => !p.required && p.validGroups.length > 0)
    .sort((a, b) => a.validGroups.length - b.validGroups.length);

  const ordered = [...requiredList, ...optionalList];

  // Suffix sums for fast branch-and-bound pruning on credits & subject count
  const n = ordered.length;
  const maxRemainingCredits = new Array(n + 1).fill(0);
  const maxRemainingCount = new Array(n + 1).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    maxRemainingCredits[i] = maxRemainingCredits[i + 1] + ordered[i].credits;
    maxRemainingCount[i] = maxRemainingCount[i + 1] + 1;
  }

  const results = [];
  let nodesVisited = 0;
  let truncated = false;

  const currentPicks = [];

  function backtrack(idx, usedMask, currentCredits, currentCount) {
    if (truncated) return;
    nodesVisited++;
    if (nodesVisited > maxNodes) {
      truncated = true;
      return;
    }

    // Pruning: exceeded max credits or max subjects
    if (currentCredits > maxCredits || currentCount > maxSubjects) return;
    // Pruning: impossible to reach minCredits or minSubjects
    if (currentCredits + maxRemainingCredits[idx] < minCredits) return;
    if (currentCount + maxRemainingCount[idx] < minSubjects) return;

    if (idx === n) {
      if (currentCount > 0 && currentCredits >= minCredits && currentCount >= minSubjects) {
        const snapshot = currentPicks.map((p) => ({ ...p }));
        const stats = evaluateSchedule(snapshot, usedMask);
        results.push({
          id: snapshot.map((p) => `${p.subject.code}:${p.group.number}`).join('|'),
          picks: snapshot,
          mask: new Int32Array(usedMask),
          stats,
        });
        // Collect a generous pool before final sorting so top ranked options aren't missed
        if (results.length >= maxResults * 4) {
          truncated = true;
        }
      }
      return;
    }

    const item = ordered[idx];

    // Try placing one of this subject's valid groups
    if (currentCredits + item.credits <= maxCredits && currentCount + 1 <= maxSubjects) {
      for (const vg of item.validGroups) {
        if (masksConflict(usedMask, vg.mask)) continue;
        currentPicks.push({
          subject: item.subject,
          group: vg.group,
          colorIndex: item.colorIndex,
        });
        backtrack(
          idx + 1,
          mergeMasksInto(usedMask, vg.mask),
          currentCredits + item.credits,
          currentCount + 1
        );
        currentPicks.pop();
        if (truncated) return;
      }
    }

    // If optional, also explore skipping this subject
    if (!item.required) {
      backtrack(idx + 1, usedMask, currentCredits, currentCount);
    }
  }

  backtrack(0, new Int32Array(7), 0, 0);

  // Rank results according to selected strategy
  results.sort((a, b) => {
    switch (sortBy) {
      case 'days':
        return a.stats.daysUsed - b.stats.daysUsed || a.stats.gapHours - b.stats.gapHours;
      case 'cupos':
        return (b.stats.minCupos ?? -1) - (a.stats.minCupos ?? -1) || (b.stats.avgCupos ?? -1) - (a.stats.avgCupos ?? -1);
      case 'late_start':
        return b.stats.earliestHour - a.stats.earliestHour || a.stats.gapHours - b.stats.gapHours;
      case 'early_end':
        return a.stats.latestHour - b.stats.latestHour || a.stats.gapHours - b.stats.gapHours;
      case 'credits_desc':
        return b.stats.totalCredits - a.stats.totalCredits || a.stats.gapHours - b.stats.gapHours;
      case 'gaps':
      default:
        return a.stats.gapHours - b.stats.gapHours || a.stats.daysUsed - b.stats.daysUsed;
    }
  });

  return {
    schedules: results.slice(0, maxResults),
    totalFound: results.length,
    truncated,
    diagnostics: {
      reason: results.length === 0 ? 'conflict' : 'ok',
      blockedSubjects,
      nodesVisited,
    },
  };
}

/**
 * Generates an .ics calendar file for Google Calendar / Outlook / Apple Calendar
 */
export function exportScheduleToICS(schedule, semesterLabel = 'Amigo UNAL') {
  const pad = (n) => String(n).padStart(2, '0');
  const now = new Date();
  const stamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`;

  // Compute Monday of current week as reference anchor
  const monday = new Date(now);
  const diffToMon = (monday.getDay() + 6) % 7;
  monday.setDate(monday.getDate() - diffToMon);

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Amigo UNAL//Kairos Schedule Builder//ES',
    'CALSCALE:GREGORIAN',
    'X-WR-CALNAME:Horario Amigo UNAL',
    'X-WR-TIMEZONE:America/Bogota',
  ];

  schedule.picks.forEach((pick, idx) => {
    (pick.group.sessions || []).forEach((ses, sIdx) => {
      const dayIdx = typeof ses.day === 'number' ? ses.day : normalizeDayIndex(ses.day);
      if (dayIdx < 0 || dayIdx > 6) return;
      const evDate = new Date(monday);
      evDate.setDate(monday.getDate() + dayIdx);
      const ymd = `${evDate.getFullYear()}${pad(evDate.getMonth() + 1)}${pad(evDate.getDate())}`;
      const startHM = formatHour(ses.start).replace(':', '') + '00';
      const endHM = formatHour(ses.end).replace(':', '') + '00';

      lines.push(
        'BEGIN:VEVENT',
        `UID:amigo-unal-${pick.subject.code}-${pick.group.number}-${idx}-${sIdx}@amigounal`,
        `DTSTAMP:${stamp}`,
        `DTSTART;TZID=America/Bogota:${ymd}T${startHM}`,
        `DTEND;TZID=America/Bogota:${ymd}T${endHM}`,
        `RRULE:FREQ=WEEKLY;COUNT=16;BYDAY=${DAYS[dayIdx].ics}`,
        `SUMMARY:${pick.subject.name} (Gr. ${pick.group.number})`,
        `LOCATION:${ses.room || 'UNAL Sede Medellín'}`,
        `DESCRIPTION:Código: ${pick.subject.code}\\nGrupo: ${pick.group.number}\\nDocente: ${pick.group.teacher || 'Por definir'}\\nCréditos: ${pick.subject.credits}\\nGenerado con ${semesterLabel}`,
        'END:VEVENT'
      );
    });
  });

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
