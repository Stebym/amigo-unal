/**
 * Amigo UNAL - Vista del Armador de Horarios estilo Kairos (hasta 20 materias)
 */

import {
  DAYS,
  HOUR_START,
  HOUR_END,
  MAX_SUBJECTS,
  KAIROS_PALETTE,
  generateSchedules,
  exportScheduleToICS,
  formatHour,
  timeToSlot,
  normalizeDayIndex,
} from './kairos-engine.js';
import { parseSiaPastedCourse } from './sia-groups-parser.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function cuposBadge(cupos) {
  if (cupos === null || cupos === undefined) return '<span class="badge badge-muted">Cupos N/D</span>';
  if (cupos <= 0) return '<span class="badge badge-red">0 cupos</span>';
  if (cupos <= 5) return `<span class="badge badge-amber">${cupos} cupos</span>`;
  return `<span class="badge badge-green">${cupos} cupos</span>`;
}

function formatSessionsShort(sessions) {
  return (sessions || [])
    .map((s) => {
      const d = DAYS[typeof s.day === 'number' ? s.day : normalizeDayIndex(s.day)]?.short || '?';
      return `${d} ${formatHour(s.start)}-${formatHour(s.end)}${s.room ? ` (${s.room})` : ''}`;
    })
    .join(', ');
}

function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportScheduleToCSV(schedule) {
  const rows = [
    ['Código', 'Asignatura', 'Grupo', 'Créditos', 'Docente', 'Cupos', 'Horario y Salón'],
    ...schedule.picks.map((p) => [
      p.subject.code,
      p.subject.name,
      p.group.number,
      p.subject.credits || 0,
      p.group.teacher || 'Sin asignar',
      p.group.cupos ?? 'N/D',
      formatSessionsShort(p.group.sessions),
    ]),
  ];
  const csv = rows
    .map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
    .join('\r\n');
  downloadFile('horario-amigo-unal.csv', '\uFEFF' + csv, 'text/csv;charset=utf-8');
}

function exportScheduleToPNG(schedule) {
  const canvas = document.createElement('canvas');
  const w = 1360;
  const h = 880;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f4f3ee';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#19201c';
  ctx.font = 'bold 24px Georgia, serif';
  ctx.fillText('Amigo UNAL, Horario Kairos (Sede Medellín)', 28, 40);
  ctx.fillStyle = '#45514a';
  ctx.font = '14px sans-serif';
  ctx.fillText(
    `${schedule.stats.subjectCount} materias, ${schedule.stats.totalCredits} créditos, ${schedule.stats.daysUsed} días, ${schedule.stats.gapHours}h huecos`,
    28,
    64
  );

  const left = 72;
  const top = 90;
  const gridW = w - left - 24;
  const gridH = h - top - 28;
  const daysShown = 6;
  const colW = gridW / daysShown;
  const hours = HOUR_END - HOUR_START;
  const rowH = gridH / hours;

  ctx.fillStyle = '#fbfbf8';
  ctx.fillRect(left, top, gridW, gridH);

  ctx.strokeStyle = '#d4d1c5';
  ctx.lineWidth = 1;
  for (let d = 0; d < daysShown; d++) {
    const x = left + d * colW;
    ctx.fillStyle = '#19201c';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(DAYS[d].short, x + colW / 2 - 14, top - 10);
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, top + gridH);
    ctx.stroke();
  }
  for (let hr = 0; hr <= hours; hr++) {
    const y = top + hr * rowH;
    ctx.fillStyle = '#59655e';
    ctx.font = '12px monospace';
    ctx.fillText(`${String(HOUR_START + hr).padStart(2, '0')}:00`, 16, y + 4);
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(left + gridW, y);
    ctx.stroke();
  }

  for (const pick of schedule.picks) {
    const pal = KAIROS_PALETTE[pick.colorIndex % KAIROS_PALETTE.length];
    for (const ses of pick.group.sessions || []) {
      const dayIdx = typeof ses.day === 'number' ? ses.day : normalizeDayIndex(ses.day);
      if (dayIdx < 0 || dayIdx >= daysShown) continue;
      const startSlot = timeToSlot(ses.start);
      const endSlot = timeToSlot(ses.end);
      const x = left + dayIdx * colW + 4;
      const y = top + (startSlot / 2) * rowH + 2;
      const bw = colW - 8;
      const bh = Math.max(24, ((endSlot - startSlot) / 2) * rowH - 4);

      ctx.fillStyle = pal.bg;
      ctx.beginPath();
      ctx.roundRect(x, y, bw, bh, 5);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 12px sans-serif';
      const title = pick.subject.name.length > 26 ? pick.subject.name.slice(0, 25) + '...' : pick.subject.name;
      ctx.fillText(title, x + 8, y + 18);
      ctx.font = '11px sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fillText(`Gr. ${pick.group.number}, ${ses.room || 'UNAL'}`, x + 8, y + 34);
      if (bh >= 52 && pick.group.teacher) {
        const prof = pick.group.teacher.length > 26 ? pick.group.teacher.slice(0, 25) + '...' : pick.group.teacher;
        ctx.fillText(prof, x + 8, y + 49);
      }
    }
  }

  const a = document.createElement('a');
  a.download = 'horario-amigo-unal.png';
  a.href = canvas.toDataURL('image/png');
  a.click();
}

export function renderKairosView(container, app) {
  const { kairosSubjects, kairosOptions, kairosIndex, kairosFavorites, expandedSubjectCodes } = app.state;
  const blockedCells = new Set(kairosOptions.blockedCells || []);

  const solver = generateSchedules(kairosSubjects, {
    onlyAvailableSeats: kairosOptions.onlyAvailableSeats,
    blockedCells,
    minCredits: Number(kairosOptions.minCredits) || 0,
    maxCredits: Number(kairosOptions.maxCredits) || 99,
    minSubjects: Number(kairosOptions.minSubjects) || 0,
    maxSubjects: Number(kairosOptions.maxSubjects) || MAX_SUBJECTS,
    sortBy: kairosOptions.sortBy || 'gaps',
    maxResults: 250,
  });

  const schedules = solver.schedules;
  const safeIndex = schedules.length > 0 ? Math.max(0, Math.min(kairosIndex, schedules.length - 1)) : 0;
  const currentSchedule = schedules[safeIndex] || null;
  const isFav = currentSchedule && kairosFavorites.some((f) => f.id === currentSchedule.id);
  const activeCount = kairosSubjects.filter((s) => s.enabled !== false).length;

  container.innerHTML = `
    <div class="kairos-layout">
      <div class="kairos-sidebar">
        <div class="card" style="padding:16px">
          <div class="card-header" style="margin-bottom:12px">
            <div>
              <h2 class="card-title">Materias cargadas</h2>
              <p class="card-subtitle">${kairosSubjects.length} de ${MAX_SUBJECTS} disponibles en tu sesión de horarios</p>
            </div>
          </div>

          <div class="flex gap-8" style="margin-bottom:10px">
            <input type="search" id="kairosQuickSearch" placeholder="Buscar materia en Sede Medellín..." style="flex:1;min-width:0" aria-label="Buscar materia para agregar a Kairos" />
          </div>
          <div id="kairosSearchDropdown" style="display:none;max-height:220px;overflow-y:auto;border:1px solid var(--reticula);border-radius:5px;background-color:var(--hoja);margin-bottom:10px"></div>

          <div class="flex gap-8 wrap" style="margin-bottom:12px">
            <button type="button" class="btn btn-primary btn-xs" id="openCatalogFromKairosBtn">Explorar catálogo</button>
            <button type="button" class="btn btn-accent btn-xs" id="pasteSiaCourseBtn">Pegar del SIA</button>
            <button type="button" class="btn btn-secondary btn-xs" id="addManualCourseBtn">Agregar manual</button>
            <button type="button" class="btn btn-secondary btn-xs" id="saveSessionBtn">Guardar sesión</button>
            <button type="button" class="btn btn-secondary btn-xs" id="loadSessionBtn">Abrir sesión</button>
            ${kairosSubjects.length > 0 ? '<button type="button" class="btn btn-danger btn-xs" id="clearKairosBtn">Vaciar</button>' : ''}
          </div>

          <div id="kairosSubjectsList" style="display:flex;flex-direction:column;gap:8px;max-height:420px;overflow-y:auto">
            ${
              kairosSubjects.length === 0
                ? `<div class="empty-state" style="padding:20px 10px">
                    Aún no hay materias cargadas.<br/>
                    <span class="text-xs">Busca arriba, selecciona desde Catálogo y cupos o pega grupos directo del SIA.</span>
                   </div>`
                : kairosSubjects
                    .map((sub, idx) => {
                      const pal = KAIROS_PALETTE[idx % KAIROS_PALETTE.length];
                      const isExpanded = expandedSubjectCodes.includes(sub.code);
                      const openGroups = (sub.groups || []).filter((g) => !g.disabled && (g.cupos === null || g.cupos > 0)).length;
                      return `
                        <div class="subject-item" style="opacity:${sub.enabled === false ? 0.55 : 1}">
                          <div class="subject-item-head">
                            <label class="flex items-center gap-8" style="cursor:pointer;flex:1;align-items:flex-start">
                              <input type="checkbox" class="sub-toggle" data-code="${escapeHtml(sub.code)}" ${sub.enabled !== false ? 'checked' : ''} style="margin-top:3px" />
                              <span class="subject-swatch" style="--sub-color:${pal.bg}"></span>
                              <span class="subject-item-title">${escapeHtml(sub.name)}</span>
                            </label>
                            <button type="button" class="btn btn-ghost btn-xs sub-remove" data-code="${escapeHtml(sub.code)}" aria-label="Eliminar ${escapeHtml(sub.name)}">Quitar</button>
                          </div>
                          <div class="subject-item-meta">
                            <span class="mono">${escapeHtml(sub.code)}</span>
                            <span>${sub.credits || 0} cr.</span>
                            <span>${openGroups}/${(sub.groups || []).length} gr.</span>
                            <button type="button" class="btn btn-xs ${sub.required !== false ? 'btn-primary' : 'btn-secondary'} sub-req-toggle" data-code="${escapeHtml(sub.code)}">
                              ${sub.required !== false ? 'Obligatoria' : 'Opcional'}
                            </button>
                            <button type="button" class="btn btn-ghost btn-xs sub-expand" data-code="${escapeHtml(sub.code)}">
                              ${isExpanded ? 'Ocultar grupos' : 'Ver grupos'}
                            </button>
                          </div>
                          ${
                            isExpanded
                              ? `<div class="subject-groups-drawer">
                                  ${(sub.groups || [])
                                    .map(
                                      (g) => `
                                      <label class="group-check-row" style="cursor:pointer">
                                        <input type="checkbox" class="grp-toggle" data-code="${escapeHtml(sub.code)}" data-gid="${escapeHtml(g.id)}" ${!g.disabled ? 'checked' : ''} />
                                        <div style="flex:1;min-width:0">
                                          <div class="flex items-center justify-between gap-8">
                                            <strong>Grupo ${escapeHtml(g.number)}</strong>
                                            ${cuposBadge(g.cupos)}
                                          </div>
                                          <div class="text-xs text-muted">${escapeHtml(g.teacher || 'Sin docente')}</div>
                                          <div class="text-xs mono">${escapeHtml(formatSessionsShort(g.sessions))}</div>
                                        </div>
                                      </label>
                                    `
                                    )
                                    .join('')}
                                 </div>`
                              : ''
                          }
                        </div>
                      `;
                    })
                    .join('')
            }
          </div>
        </div>

        <div class="card" style="padding:16px">
          <div class="card-header" style="margin-bottom:12px">
            <h3 class="card-title">Filtros de combinación</h3>
          </div>

          <label class="flex items-center gap-8 text-sm" style="margin-bottom:12px;cursor:pointer">
            <input type="checkbox" id="optOnlySeats" ${kairosOptions.onlyAvailableSeats ? 'checked' : ''} />
            <span>Solo grupos con cupos disponibles</span>
          </label>

          <div style="margin-bottom:12px">
            <label for="optSortBy" class="text-xs text-muted" style="display:block;margin-bottom:4px">Criterio de ordenamiento</label>
            <select id="optSortBy" style="width:100%">
              <option value="gaps" ${kairosOptions.sortBy === 'gaps' ? 'selected' : ''}>Menos huecos entre clases</option>
              <option value="days" ${kairosOptions.sortBy === 'days' ? 'selected' : ''}>Menos días en campus</option>
              <option value="cupos" ${kairosOptions.sortBy === 'cupos' ? 'selected' : ''}>Mayor disponibilidad de cupos</option>
              <option value="late_start" ${kairosOptions.sortBy === 'late_start' ? 'selected' : ''}>Entrada más tarde</option>
              <option value="early_end" ${kairosOptions.sortBy === 'early_end' ? 'selected' : ''}>Salida más temprano</option>
              <option value="credits_desc" ${kairosOptions.sortBy === 'credits_desc' ? 'selected' : ''}>Mayor número de créditos</option>
            </select>
          </div>

          <div class="grid grid-2" style="gap:8px;margin-bottom:10px">
            <div>
              <label for="optMinCredits" class="text-xs text-muted">Mín. créditos</label>
              <input type="number" id="optMinCredits" min="0" max="40" value="${kairosOptions.minCredits}" style="width:100%" />
            </div>
            <div>
              <label for="optMaxCredits" class="text-xs text-muted">Máx. créditos</label>
              <input type="number" id="optMaxCredits" min="1" max="80" value="${kairosOptions.maxCredits}" style="width:100%" />
            </div>
            <div>
              <label for="optMinSubjects" class="text-xs text-muted">Mín. materias</label>
              <input type="number" id="optMinSubjects" min="0" max="${MAX_SUBJECTS}" value="${kairosOptions.minSubjects}" style="width:100%" />
            </div>
            <div>
              <label for="optMaxSubjects" class="text-xs text-muted">Máx. materias</label>
              <input type="number" id="optMaxSubjects" min="1" max="${MAX_SUBJECTS}" value="${kairosOptions.maxSubjects}" style="width:100%" />
            </div>
          </div>

          <div class="flex items-center justify-between text-xs text-muted" style="padding-top:8px;border-top:1px solid var(--reticula)">
            <span>Franjas bloqueadas: <strong>${blockedCells.size}</strong></span>
            ${blockedCells.size > 0 ? '<button type="button" class="btn btn-ghost btn-xs" id="clearBlockedCellsBtn">Desbloquear todo</button>' : '<span>Clic en celdas vacías para bloquear</span>'}
          </div>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:16px">
        <div class="card" style="padding:16px">
          <div class="timetable-toolbar">
            <div class="timetable-nav">
              <button type="button" class="btn btn-secondary btn-sm" id="prevSchedBtn" ${schedules.length <= 1 ? 'disabled' : ''}>Anterior</button>
              <span class="mono" style="font-weight:600;font-size:14px;padding:0 6px">
                ${schedules.length > 0 ? `${safeIndex + 1} / ${schedules.length}${solver.truncated ? '+' : ''}` : '0 combinaciones'}
              </span>
              <button type="button" class="btn btn-secondary btn-sm" id="nextSchedBtn" ${schedules.length <= 1 ? 'disabled' : ''}>Siguiente</button>
            </div>

            ${
              currentSchedule
                ? `<div class="meta-list">
                    <span class="badge badge-green">${currentSchedule.stats.subjectCount} materias, ${currentSchedule.stats.totalCredits} cr.</span>
                    <span class="badge badge-blue">${currentSchedule.stats.daysUsed} días</span>
                    <span class="badge badge-amber">${currentSchedule.stats.gapHours}h huecos</span>
                    ${currentSchedule.stats.minCupos !== null ? `<span class="badge ${currentSchedule.stats.minCupos > 0 ? 'badge-green' : 'badge-red'}">Mín. cupos: ${currentSchedule.stats.minCupos}</span>` : ''}
                  </div>`
                : ''
            }

            <div class="flex items-center gap-8 wrap">
              <select id="optBlockFormat" style="padding:5px 8px;font-size:12.5px" aria-label="Formato de etiquetas en bloques">
                <option value="ASIG_LUG" ${(kairosOptions.blockFormat || 'ASIG_LUG') === 'ASIG_LUG' ? 'selected' : ''}>ASIG (LUG)</option>
                <option value="ASIG_PROF" ${kairosOptions.blockFormat === 'ASIG_PROF' ? 'selected' : ''}>ASIG + DOCENTE</option>
                <option value="COD_GRP" ${kairosOptions.blockFormat === 'COD_GRP' ? 'selected' : ''}>CÓDIGO + GR</option>
              </select>
              ${
                currentSchedule
                  ? `
                    <button type="button" class="btn btn-secondary btn-sm" id="randomSchedBtn" ${schedules.length <= 1 ? 'disabled' : ''}>Aleatorio</button>
                    <button type="button" class="btn ${isFav ? 'btn-primary' : 'btn-secondary'} btn-sm" id="favSchedBtn">${isFav ? 'Guardado' : 'Guardar'}</button>
                    <button type="button" class="btn btn-secondary btn-sm" id="exportPngBtn">PNG</button>
                    <button type="button" class="btn btn-secondary btn-sm" id="exportCsvBtn">Excel</button>
                    <button type="button" class="btn btn-secondary btn-sm" id="exportIcsBtn">ICS</button>
                  `
                  : ''
              }
            </div>
          </div>

          ${
            activeCount > 0 && schedules.length === 0
              ? `<div class="card" style="background-color:var(--ladrillo-suave);border-color:var(--ladrillo);margin-bottom:12px;padding:12px 14px">
                  <strong>No se encontraron combinaciones sin cruces con los filtros actuales.</strong>
                  <div class="text-xs" style="margin-top:4px">
                    ${
                      solver.diagnostics.blockedSubjects?.length
                        ? `Materias sin grupos disponibles por filtros o bloqueos: <strong>${solver.diagnostics.blockedSubjects.map((b) => `${b.code} ${b.name}`).join(', ')}</strong>.`
                        : 'Prueba marcar algunas materias como Opcionales, ajustar el rango de créditos, desactivar Solo con cupos o desbloquear franjas.'
                    }
                  </div>
                </div>`
              : ''
          }

          <div class="timetable-grid-wrap">
            <div class="timetable-grid">
              <div class="tt-header tt-header-time">Hora</div>
              ${DAYS.slice(0, 6)
                .map(
                  (d) => `
                  <div class="tt-header">
                    <span>${d.short}</span>
                    <button type="button" class="btn btn-ghost btn-xs block-day-btn" data-day="${d.id}" title="Bloquear o desbloquear ${d.short}">Bloquear</button>
                  </div>
                `
                )
                .join('')}

              <div>
                ${Array.from({ length: HOUR_END - HOUR_START }, (_, i) => {
                  const h = HOUR_START + i;
                  return `<div class="tt-hour-cell">${String(h).padStart(2, '0')}:00</div>`;
                }).join('')}
              </div>

              ${DAYS.slice(0, 6)
                .map((d) => {
                  const dayBlocks = [];
                  if (currentSchedule) {
                    for (const pick of currentSchedule.picks) {
                      const pal = KAIROS_PALETTE[pick.colorIndex % KAIROS_PALETTE.length];
                      for (const ses of pick.group.sessions || []) {
                        const dayIdx = typeof ses.day === 'number' ? ses.day : normalizeDayIndex(ses.day);
                        if (dayIdx !== d.id) continue;
                        const sSlot = timeToSlot(ses.start);
                        const eSlot = timeToSlot(ses.end);
                        const topPx = (sSlot / 2) * 44;
                        const heightPx = Math.max(24, ((eSlot - sSlot) / 2) * 44 - 2);
                        const fmt = kairosOptions.blockFormat || 'ASIG_LUG';
                        const blockTitle = fmt === 'COD_GRP' ? `${pick.subject.code} Gr. ${pick.group.number}` : pick.subject.name;
                        const blockSub =
                          fmt === 'ASIG_PROF'
                            ? `${pick.group.teacher || 'Sin docente'}`
                            : fmt === 'COD_GRP'
                            ? `${ses.room || 'UNAL'}`
                            : `Gr. ${pick.group.number}, ${ses.room || 'UNAL'}`;
                        dayBlocks.push(`
                          <div class="tt-block" style="top:${topPx}px;height:${heightPx}px;--blk-bg:${pal.bg};--blk-border:${pal.border}"
                            title="${escapeHtml(pick.subject.name)} (${escapeHtml(pick.subject.code)}), Gr. ${escapeHtml(pick.group.number)}, ${escapeHtml(pick.group.teacher || '')}, ${formatHour(ses.start)}-${formatHour(ses.end)}, ${escapeHtml(ses.room || '')}">
                            <div class="tt-block-title">${escapeHtml(blockTitle)}</div>
                            <div class="tt-block-sub">${escapeHtml(blockSub)}</div>
                            ${heightPx >= 58 && fmt === 'ASIG_LUG' ? `<div class="tt-block-sub">${escapeHtml(pick.group.teacher || '')}</div>` : ''}
                          </div>
                        `);
                      }
                    }
                  }

                  const bgSlots = Array.from({ length: HOUR_END - HOUR_START }, (_, i) => {
                    const h = HOUR_START + i;
                    const cellKey = `${d.id}-${h}`;
                    const isBlocked = blockedCells.has(cellKey);
                    return `<div class="tt-slot-bg ${isBlocked ? 'blocked' : ''}" data-cell="${cellKey}" title="Clic para ${isBlocked ? 'desbloquear' : 'bloquear'} ${d.short} ${String(h).padStart(2, '0')}:00"></div>`;
                  }).join('');

                  return `<div class="tt-day-col">${bgSlots}${dayBlocks.join('')}</div>`;
                })
                .join('')}
            </div>
          </div>
        </div>

        ${
          currentSchedule
            ? `<div class="card" style="padding:16px">
                <div class="card-header" style="margin-bottom:10px">
                  <h3 class="card-title">Detalle de grupos y cupos (opción #${safeIndex + 1})</h3>
                  <a class="btn btn-ghost btn-xs" href="https://sia.unal.edu.co/Catalogo/facespublico/public/servicioPublico.jsf?taskflowId=task-flow-AC_CatalogoAsignaturas" target="_blank" rel="noopener noreferrer">Verificar en SIA</a>
                </div>
                <div class="table-wrap">
                  <table class="data-table">
                    <thead>
                      <tr>
                        <th>Código</th>
                        <th>Asignatura</th>
                        <th>Grupo</th>
                        <th>Cr.</th>
                        <th>Docente</th>
                        <th>Horario y salón</th>
                        <th>Cupos</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${currentSchedule.picks
                        .map(
                          (p) => `
                          <tr>
                            <td class="mono">${escapeHtml(p.subject.code)}</td>
                            <td><strong>${escapeHtml(p.subject.name)}</strong></td>
                            <td class="mono"><strong>${escapeHtml(p.group.number)}</strong></td>
                            <td class="mono">${p.subject.credits || 0}</td>
                            <td>${escapeHtml(p.group.teacher || 'Sin asignar')}</td>
                            <td class="mono text-xs">${escapeHtml(formatSessionsShort(p.group.sessions))}</td>
                            <td>${cuposBadge(p.group.cupos)}</td>
                          </tr>
                        `
                        )
                        .join('')}
                    </tbody>
                  </table>
                </div>
              </div>`
            : ''
        }

        ${
          kairosFavorites.length > 0
            ? `<div class="card" style="padding:16px">
                <h3 class="card-title" style="margin-bottom:10px">Horarios favoritos guardados (${kairosFavorites.length})</h3>
                <div class="flex gap-8 wrap">
                  ${kairosFavorites
                    .map(
                      (fav, i) => `
                      <div class="step-box flex items-center gap-8" style="padding:6px 10px">
                        <button type="button" class="btn btn-ghost btn-xs load-fav-btn" data-id="${escapeHtml(fav.id)}">
                          Opción ${i + 1}: ${fav.stats.subjectCount} mat., ${fav.stats.totalCredits} cr., ${fav.stats.daysUsed}d
                        </button>
                        <button type="button" class="btn btn-ghost btn-xs del-fav-btn" data-id="${escapeHtml(fav.id)}">Quitar</button>
                      </div>
                    `
                    )
                    .join('')}
                </div>
              </div>`
            : ''
        }
      </div>
    </div>
  `;

  const searchInput = container.querySelector('#kairosQuickSearch');
  const dropdown = container.querySelector('#kairosSearchDropdown');

  searchInput.addEventListener('input', () => {
    const q = searchInput.value.trim().toLowerCase();
    if (q.length < 2) {
      dropdown.style.display = 'none';
      return;
    }
    const matches = (app.state.catalog?.courses || [])
      .filter((c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q))
      .slice(0, 14);

    if (matches.length === 0) {
      dropdown.innerHTML = '<div class="text-xs text-muted" style="padding:10px">Sin resultados en el catálogo.</div>';
    } else {
      dropdown.innerHTML = matches
        .map(
          (c) => `
          <div class="quick-add-row" data-code="${escapeHtml(c.code)}" style="padding:8px 10px;border-bottom:1px solid var(--reticula);cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12.5px">
            <div>
              <strong>${escapeHtml(c.name)}</strong>
              <div class="text-xs text-muted mono">${escapeHtml(c.code)}, ${c.credits} cr., ${(c.groups || []).length} grupos</div>
            </div>
            <span class="badge badge-green">Agregar</span>
          </div>
        `
        )
        .join('');
    }
    dropdown.style.display = 'block';

    dropdown.querySelectorAll('.quick-add-row').forEach((el) => {
      el.addEventListener('click', () => {
        const course = app.state.catalog.courses.find((c) => c.code === el.dataset.code);
        if (course) {
          app.addSubjectToKairos(course);
          searchInput.value = '';
          dropdown.style.display = 'none';
        }
      });
    });
  });

  container.querySelector('#openCatalogFromKairosBtn').addEventListener('click', () => app.switchTab('catalog'));

  container.querySelector('#saveSessionBtn').addEventListener('click', () => {
    const payload = {
      app: 'Amigo UNAL Kairos Session',
      exportedAt: new Date().toISOString(),
      subjects: app.state.kairosSubjects,
      options: app.state.kairosOptions,
    };
    downloadFile('sesion-amigo-unal.json', JSON.stringify(payload, null, 2), 'application/json');
    app.toast('Sesión Kairos guardada (.json)');
  });

  container.querySelector('#loadSessionBtn').addEventListener('click', () => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.json';
    inp.onchange = async () => {
      const file = inp.files?.[0];
      if (!file) return;
      try {
        const data = JSON.parse(await file.text());
        if (!Array.isArray(data.subjects)) throw new Error('Archivo de sesión inválido');
        app.importKairosSession(data.subjects, data.options);
        app.toast(`Sesión cargada (${data.subjects.length} materias)`);
      } catch (err) {
        app.toast(err.message, 'error');
      }
    };
    inp.click();
  });

  container.querySelector('#optBlockFormat').addEventListener('change', (e) => {
    app.updateKairosOptions({ blockFormat: e.target.value });
  });

  const clearBtn = container.querySelector('#clearKairosBtn');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      app.clearKairosSubjects();
      app.toast('Lista de Kairos vaciada');
    });
  }

  container.querySelector('#pasteSiaCourseBtn').addEventListener('click', () => {
    app.openModal(
      'Pegar materia directo del SIA',
      `
        <p class="text-sm text-muted" style="margin-top:0">
          Abre la asignatura en el <a href="https://sia.unal.edu.co/Catalogo/facespublico/public/servicioPublico.jsf?taskflowId=task-flow-AC_CatalogoAsignaturas" target="_blank" rel="noopener">Catálogo SIA</a> o en el Buscador de Cursos, copia el nombre, créditos y sus grupos con cupos y horario, y pégalos aquí:
        </p>
        <textarea id="siaPasteGroupsInput" class="sia-textarea" placeholder="Ejemplo:
FÍSICA MODERNA (1000018-M)
Créditos: 3
(1) Grupo 1
Profesor: SAMUEL HUERTAS
Cupos disponibles: 8
MARTES de 06:00 a 08:00. Bloque 21-407."></textarea>
        <div class="flex justify-between items-center" style="margin-top:12px">
          <span class="text-xs text-muted">Útil durante inscripciones para verificar cupos al instante.</span>
          <button type="button" class="btn btn-primary" id="confirmPasteSiaCourseBtn">Agregar a Kairos</button>
        </div>
      `
    );
    document.querySelector('#confirmPasteSiaCourseBtn').addEventListener('click', () => {
      try {
        const parsed = parseSiaPastedCourse(document.querySelector('#siaPasteGroupsInput').value);
        app.addSubjectToKairos(parsed);
        app.closeModal();
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });
  });

  container.querySelector('#addManualCourseBtn').addEventListener('click', () => {
    app.openModal(
      'Agregar materia manual',
      `
        <div class="grid grid-2" style="gap:10px">
          <div>
            <label for="manCode" class="text-xs text-muted">Código</label>
            <input type="text" id="manCode" placeholder="3006876" style="width:100%" />
          </div>
          <div>
            <label for="manCredits" class="text-xs text-muted">Créditos</label>
            <input type="number" id="manCredits" value="3" min="1" max="12" style="width:100%" />
          </div>
          <div style="grid-column:1 / -1">
            <label for="manName" class="text-xs text-muted">Nombre de la asignatura</label>
            <input type="text" id="manName" placeholder="Taller V Electrónica Digital" style="width:100%" />
          </div>
          <div>
            <label for="manGroup" class="text-xs text-muted">Grupo</label>
            <input type="text" id="manGroup" value="1" style="width:100%" />
          </div>
          <div>
            <label for="manCupos" class="text-xs text-muted">Cupos disponibles</label>
            <input type="number" id="manCupos" value="15" min="0" style="width:100%" />
          </div>
          <div style="grid-column:1 / -1">
            <label for="manTeacher" class="text-xs text-muted">Docente</label>
            <input type="text" id="manTeacher" placeholder="Nombre del profesor" style="width:100%" />
          </div>
          <div>
            <label for="manDay1" class="text-xs text-muted">Día sesión 1</label>
            <select id="manDay1" style="width:100%">
              ${DAYS.slice(0, 6).map((d) => `<option value="${d.id}">${d.key}</option>`).join('')}
            </select>
          </div>
          <div class="flex gap-8">
            <input type="text" id="manStart1" value="08:00" placeholder="08:00" style="width:50%" aria-label="Inicio sesión 1" />
            <input type="text" id="manEnd1" value="10:00" placeholder="10:00" style="width:50%" aria-label="Fin sesión 1" />
          </div>
          <div>
            <label for="manDay2" class="text-xs text-muted">Día sesión 2 (opcional)</label>
            <select id="manDay2" style="width:100%">
              <option value="-1">Ninguno</option>
              ${DAYS.slice(0, 6).map((d) => `<option value="${d.id}" ${d.id === 2 ? 'selected' : ''}>${d.key}</option>`).join('')}
            </select>
          </div>
          <div class="flex gap-8">
            <input type="text" id="manStart2" value="08:00" placeholder="08:00" style="width:50%" aria-label="Inicio sesión 2" />
            <input type="text" id="manEnd2" value="10:00" placeholder="10:00" style="width:50%" aria-label="Fin sesión 2" />
          </div>
        </div>
        <div class="flex justify-between items-center" style="margin-top:14px">
          <span class="text-xs text-muted">Si repites el código, el grupo se suma a la materia existente.</span>
          <button type="button" class="btn btn-primary" id="saveManualCourseBtn">Guardar</button>
        </div>
      `
    );
    document.querySelector('#saveManualCourseBtn').addEventListener('click', () => {
      const code = (document.querySelector('#manCode').value || `MAN-${Date.now().toString().slice(-4)}`).trim().toUpperCase();
      const name = document.querySelector('#manName').value.trim();
      if (!name) return app.toast('Escribe el nombre de la asignatura', 'error');
      const sessions = [
        {
          day: Number(document.querySelector('#manDay1').value),
          start: document.querySelector('#manStart1').value.trim(),
          end: document.querySelector('#manEnd1').value.trim(),
          room: 'UNAL',
        },
      ];
      const day2 = Number(document.querySelector('#manDay2').value);
      if (day2 >= 0) {
        sessions.push({
          day: day2,
          start: document.querySelector('#manStart2').value.trim(),
          end: document.querySelector('#manEnd2').value.trim(),
          room: 'UNAL',
        });
      }
      const grpNum = document.querySelector('#manGroup').value.trim() || '1';
      app.addSubjectToKairos({
        code,
        name,
        credits: Number(document.querySelector('#manCredits').value) || 3,
        groups: [
          {
            id: `${code}-G${grpNum}-${Date.now()}`,
            number: grpNum,
            teacher: document.querySelector('#manTeacher').value.trim() || 'Por definir',
            cupos: Number(document.querySelector('#manCupos').value),
            sessions,
          },
        ],
      }, true);
      app.closeModal();
    });
  });

  container.querySelectorAll('.sub-toggle').forEach((el) => {
    el.addEventListener('change', () => app.toggleKairosSubject(el.dataset.code, el.checked));
  });
  container.querySelectorAll('.sub-remove').forEach((el) => {
    el.addEventListener('click', () => app.removeSubjectFromKairos(el.dataset.code));
  });
  container.querySelectorAll('.sub-req-toggle').forEach((el) => {
    el.addEventListener('click', () => app.toggleKairosSubjectRequired(el.dataset.code));
  });
  container.querySelectorAll('.sub-expand').forEach((el) => {
    el.addEventListener('click', () => app.toggleExpandSubject(el.dataset.code));
  });
  container.querySelectorAll('.grp-toggle').forEach((el) => {
    el.addEventListener('change', () => app.toggleKairosGroup(el.dataset.code, el.dataset.gid, el.checked));
  });

  container.querySelector('#optOnlySeats').addEventListener('change', (e) => {
    app.updateKairosOptions({ onlyAvailableSeats: e.target.checked });
  });
  container.querySelector('#optSortBy').addEventListener('change', (e) => {
    app.updateKairosOptions({ sortBy: e.target.value });
  });
  ['optMinCredits', 'optMaxCredits', 'optMinSubjects', 'optMaxSubjects'].forEach((id) => {
    const key = id.replace('opt', '').replace(/^./, (c) => c.toLowerCase());
    container.querySelector(`#${id}`).addEventListener('change', (e) => {
      app.updateKairosOptions({ [key]: Number(e.target.value) });
    });
  });

  const clearBlockedBtn = container.querySelector('#clearBlockedCellsBtn');
  if (clearBlockedBtn) {
    clearBlockedBtn.addEventListener('click', () => app.updateKairosOptions({ blockedCells: [] }));
  }

  container.querySelectorAll('.tt-slot-bg').forEach((el) => {
    el.addEventListener('click', () => {
      const key = el.dataset.cell;
      const next = new Set(blockedCells);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      app.updateKairosOptions({ blockedCells: [...next] });
    });
  });

  container.querySelectorAll('.block-day-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dayId = Number(btn.dataset.day);
      const dayKeys = Array.from({ length: HOUR_END - HOUR_START }, (_, i) => `${dayId}-${HOUR_START + i}`);
      const allBlocked = dayKeys.every((k) => blockedCells.has(k));
      const next = new Set(blockedCells);
      dayKeys.forEach((k) => (allBlocked ? next.delete(k) : next.add(k)));
      app.updateKairosOptions({ blockedCells: [...next] });
    });
  });

  container.querySelector('#prevSchedBtn').addEventListener('click', () => {
    if (schedules.length > 0) app.setKairosIndex((safeIndex - 1 + schedules.length) % schedules.length);
  });
  container.querySelector('#nextSchedBtn').addEventListener('click', () => {
    if (schedules.length > 0) app.setKairosIndex((safeIndex + 1) % schedules.length);
  });

  if (currentSchedule) {
    container.querySelector('#randomSchedBtn')?.addEventListener('click', () => {
      if (schedules.length > 1) {
        let next = safeIndex;
        while (next === safeIndex) next = Math.floor(Math.random() * schedules.length);
        app.setKairosIndex(next);
      }
    });
    container.querySelector('#favSchedBtn').addEventListener('click', () => {
      app.toggleFavoriteSchedule(currentSchedule);
    });
    container.querySelector('#exportPngBtn').addEventListener('click', () => {
      exportScheduleToPNG(currentSchedule);
      app.toast('Horario descargado como PNG');
    });
    container.querySelector('#exportCsvBtn').addEventListener('click', () => {
      exportScheduleToCSV(currentSchedule);
      app.toast('Horario exportado a Excel (CSV)');
    });
    container.querySelector('#exportIcsBtn').addEventListener('click', () => {
      const ics = exportScheduleToICS(currentSchedule);
      downloadFile('horario-amigo-unal.ics', ics, 'text/calendar;charset=utf-8');
      app.toast('Calendario .ICS descargado');
    });
  }

  container.querySelectorAll('.load-fav-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = schedules.findIndex((s) => s.id === btn.dataset.id);
      if (idx >= 0) app.setKairosIndex(idx);
      else app.toast('Este horario favorito no aparece con los filtros actuales', 'warn');
    });
  });
  container.querySelectorAll('.del-fav-btn').forEach((btn) => {
    btn.addEventListener('click', () => app.removeFavoriteSchedule(btn.dataset.id));
  });
}
