/**
 * Amigo UNAL - Parser directo de texto copiado del Buscador de Cursos / Catálogo SIA
 * Permite que un estudiante pegue directamente los grupos de una asignatura
 * desde el SIA si quiere información al segundo exacto de la inscripción.
 */

import { normalizeDayIndex } from './kairos-engine.js';

/**
 * Parses text copied from SIA Buscador de Cursos / Catálogo de Asignaturas detail page.
 * Handles common SIA formats:
 *   "FÍSICA MODERNA (1000018-M)"
 *   "Créditos: 3"
 *   "(1) Grupo 1" / "Grupo 1"
 *   "Profesor: NOMBRE APELLIDO"
 *   "Cupos disponibles: 12"
 *   "MARTES de 08:00 a 10:00. Edificio 21 - 210." or "MIÉRCOLES 14:00 - 16:00 Salón 43-102"
 */
export function parseSiaPastedCourse(rawText) {
  if (!rawText || rawText.trim().length < 10) {
    throw new Error('Pega el texto de la asignatura y sus grupos copiados desde el Catálogo o Buscador SIA.');
  }

  const text = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);

  // Extract course name & code
  let name = '';
  let code = '';
  let credits = 3;

  for (const line of lines.slice(0, 15)) {
    const codeMatch = line.match(/^(.+?)\s*\(([A-Za-z0-9-]+)\)\s*$/);
    if (codeMatch && !name && !/grupo/i.test(codeMatch[1])) {
      name = codeMatch[1].trim();
      code = codeMatch[2].trim().toUpperCase();
    }
    const credMatch = line.match(/Cr[eé]ditos\s*:?\s*(\d+)/i);
    if (credMatch) {
      credits = parseInt(credMatch[1], 10);
    }
  }

  if (!code) {
    const anyCode = text.match(/\b(\d{7}(?:-[A-Z])?)\b/);
    code = anyCode ? anyCode[1] : `CUSTOM-${Date.now().toString().slice(-4)}`;
  }
  if (!name) {
    name = lines[0].slice(0, 60);
  }

  // Extract groups
  const groups = [];
  let currentGroup = null;

  const dayPattern = /(LUNES|MARTES|MI[EÉ]RCOLES|JUEVES|VIERNES|S[AÁ]BADO|DOMINGO)\s*(?:de\s*)?(\d{1,2}(?::\d{2})?)\s*(?:a|-|–)\s*(\d{1,2}(?::\d{2})?)(?:[.,\s]*(.*))?/i;

  for (const line of lines) {
    // Detect group header: "(1) Grupo 1", "Grupo 1", "GRUPO 02", "(2) Grupo 2 - ..."
    const grpMatch = line.match(/^(?:\(\d+\)\s*)?Grupo\s+(\d+[A-Za-z]?)/i);
    if (grpMatch) {
      if (currentGroup) groups.push(currentGroup);
      currentGroup = {
        id: `${code}-G${grpMatch[1]}`,
        number: grpMatch[1],
        teacher: 'Sin asignar',
        cupos: null,
        sessions: [],
      };
      continue;
    }

    if (!currentGroup) continue;

    // Professor
    const profMatch = line.match(/^(?:Profesor|Docente)\s*:?\s*(.+)$/i);
    if (profMatch) {
      currentGroup.teacher = profMatch[1].trim() || 'Sin asignar';
      continue;
    }

    // Cupos disponibles
    const cuposMatch = line.match(/Cupos?\s*(?:disponibles)?\s*:?\s*(\d+)/i);
    if (cuposMatch) {
      currentGroup.cupos = parseInt(cuposMatch[1], 10);
      continue;
    }

    // Schedule session line
    const sesMatch = line.match(dayPattern);
    if (sesMatch) {
      const day = normalizeDayIndex(sesMatch[1]);
      if (day >= 0) {
        const start = sesMatch[2].includes(':') ? sesMatch[2] : `${sesMatch[2].padStart(2, '0')}:00`;
        const end = sesMatch[3].includes(':') ? sesMatch[3] : `${sesMatch[3].padStart(2, '0')}:00`;
        const room = (sesMatch[4] || '')
          .replace(/^[-.,:\s]+/, '')
          .replace(/\s+/g, ' ')
          .trim();
        currentGroup.sessions.push({ day, start, end, room });
      }
    }
  }

  if (currentGroup) groups.push(currentGroup);

  // Filter out empty groups with no sessions only if others have sessions
  const validGroups = groups.filter((g) => g.sessions.length > 0);

  if (validGroups.length === 0) {
    throw new Error(
      'No se encontraron grupos con horarios (ej: "Grupo 1", "LUNES de 08:00 a 10:00"). Copia el bloque completo de grupos del SIA.'
    );
  }

  return {
    code,
    name,
    credits,
    source: 'sia-paste',
    groups: validGroups,
  };
}
