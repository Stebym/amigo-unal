/**
 * Amigo UNAL - Vista de Estadísticas Académicas SIA y Simulador de PAPA, PA y PAPI
 */

import {
  parseSiaHistory,
  simulateSemester,
  computeGraduationProjections,
  computeRequiredAverageForTarget,
  TYPOLOGY_LABELS,
  TYPOLOGY_COLORS,
} from './sia-parser.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function interpolateTrailPoint(points, pct) {
  const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
  const segs = points.length - 1;
  const scaled = (clamped / 100) * segs;
  const idx = Math.min(segs - 1, Math.floor(scaled));
  const t = scaled - idx;
  const [x1, y1] = points[idx];
  const [x2, y2] = points[idx + 1];
  return [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, idx, t];
}

function buildPartialTrailPath(points, pct) {
  const [hx, hy, idx] = interpolateTrailPoint(points, pct);
  const parts = [`M ${points[0][0]} ${points[0][1]}`];
  for (let i = 1; i <= idx; i++) {
    parts.push(`L ${points[i][0]} ${points[i][1]}`);
  }
  parts.push(`L ${hx.toFixed(1)} ${hy.toFixed(1)}`);
  return { d: parts.join(' '), hx, hy };
}

function renderMountainProgress(metrics) {
  const pct = Math.max(0, Math.min(100, Number(metrics.avancePct || 0)));
  // Ascending ridge points from 0% (base) to 100% (summit)
  const trail = [
    [46, 206],
    [168, 172],
    [292, 134],
    [414, 94],
    [530, 48],
  ];
  const fullTrailD = trail.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0]} ${p[1]}`).join(' ');
  const climbed = buildPartialTrailPath(trail, pct);
  const hx = climbed.hx;
  const hy = climbed.hy;

  // Callout label kept inside SVG bounds
  const labelX = Math.max(54, Math.min(546, hx));
  const labelY = Math.max(24, hy - 40);

  const milestones = [
    { p: 0, label: '0%' },
    { p: 25, label: '25%' },
    { p: 50, label: '50%' },
    { p: 75, label: '75%' },
    { p: 100, label: '100%' },
  ];

  const remainingPct = Math.max(0, 100 - pct);
  const stageNote =
    pct >= 100
      ? 'Cima alcanzada, créditos completos.'
      : pct >= 75
      ? 'Tramo final hacia la cima de grado.'
      : pct >= 50
      ? 'Pasaste la mitad del ascenso.'
      : pct >= 25
      ? 'Buen ritmo subiendo la ladera.'
      : 'Primer tramo del recorrido universitario.';

  return `
    <div class="mountain-wrap">
      <svg class="mountain-svg" viewBox="0 0 640 245" role="img" aria-label="Avance de carrera en montaña: ${pct.toFixed(1)} por ciento">
        <!-- Secondary background ridge (Cerro El Volador silhouette) -->
        <path d="M 10 206 L 145 148 L 240 166 L 365 110 L 455 138 L 626 206 Z"
          fill="var(--hoja-alt)" stroke="var(--reticula)" stroke-width="1" />

        <!-- Main mountain body -->
        <path d="M 24 206 L 46 206 L 168 172 L 292 134 L 414 94 L 530 48 L 616 206 Z"
          fill="var(--papel)" stroke="var(--borde-fuerte)" stroke-width="1.4" />

        <!-- Subtle elevation contour lines -->
        <line x1="24" y1="206" x2="616" y2="206" stroke="var(--borde-fuerte)" stroke-width="1.5" />
        <path d="M 178 184 Q 320 158 552 178" fill="none" stroke="var(--reticula)" stroke-width="1" />
        <path d="M 284 150 Q 410 128 548 140" fill="none" stroke="var(--reticula)" stroke-width="1" />
        <path d="M 398 112 Q 478 96 544 106" fill="none" stroke="var(--reticula)" stroke-width="1" />

        <!-- Remaining dashed path -->
        <path d="${fullTrailD}" fill="none" stroke="var(--borde-fuerte)" stroke-width="2.5" stroke-dasharray="6 5" />

        <!-- Completed solid path -->
        <path d="${climbed.d}" fill="none" stroke="var(--bosque)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" />

        <!-- Summit flag at 100% -->
        <g transform="translate(530, 48)">
          <line x1="0" y1="0" x2="0" y2="-28" stroke="var(--tinta)" stroke-width="2" />
          <polygon points="0,-28 22,-21 0,-14" fill="var(--ocre)" />
          <text x="27" y="-17" font-size="11.5" font-weight="600" fill="var(--tinta)">Grado</text>
        </g>

        <!-- Milestone markers -->
        ${milestones
          .map((ms) => {
            const [mx, my] = interpolateTrailPoint(trail, ms.p);
            const reached = pct >= ms.p;
            return `
              <g>
                <circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="4"
                  fill="${reached ? 'var(--bosque)' : 'var(--hoja)'}"
                  stroke="${reached ? 'var(--bosque)' : 'var(--borde-fuerte)'}" stroke-width="1.6" />
                <text x="${mx.toFixed(1)}" y="${(my + 20).toFixed(1)}" text-anchor="middle"
                  font-size="11" font-weight="${reached ? '600' : '400'}"
                  fill="${reached ? 'var(--tinta)' : 'var(--tinta-suave)'}">${ms.label}</text>
              </g>
            `;
          })
          .join('')}

        <!-- Climber figure (muñequito subiendo la montañita) -->
        <g transform="translate(${hx.toFixed(1)}, ${hy.toFixed(1)})">
          <!-- Shadow on slope -->
          <ellipse cx="0" cy="0" rx="8" ry="2.6" fill="var(--reticula)" />
          <!-- Trekking pole -->
          <line x1="6" y1="-15" x2="12" y2="-1" stroke="var(--tinta-media)" stroke-width="1.5" />
          <!-- Backpack -->
          <rect x="-9" y="-20" width="6" height="9" rx="2" fill="var(--ocre)" />
          <!-- Legs -->
          <line x1="-1" y1="-9" x2="-5" y2="-1" stroke="var(--tinta)" stroke-width="2.2" stroke-linecap="round" />
          <line x1="1" y1="-9" x2="5" y2="-2" stroke="var(--tinta)" stroke-width="2.2" stroke-linecap="round" />
          <!-- Torso -->
          <line x1="0" y1="-20" x2="0" y2="-9" stroke="var(--bosque)" stroke-width="3.6" stroke-linecap="round" />
          <!-- Arm holding pole -->
          <line x1="1" y1="-17" x2="7" y2="-13" stroke="var(--bosque)" stroke-width="2" stroke-linecap="round" />
          <!-- Head -->
          <circle cx="1" cy="-25" r="4.2" fill="var(--tinta)" />
        </g>

        <!-- Percentage callout tag above climber -->
        <g transform="translate(${labelX.toFixed(1)}, ${labelY.toFixed(1)})">
          <rect x="-34" y="-14" width="68" height="22" rx="4" fill="var(--bosque)" />
          <text x="0" y="1" text-anchor="middle" font-size="12" font-weight="700" fill="var(--sobre-acento)">${pct.toFixed(1)}%</text>
        </g>

        <!-- Ground caption -->
        <text x="46" y="232" font-size="11.5" fill="var(--tinta-suave)">Inicio (0 cr.)</text>
        <text x="530" y="232" text-anchor="middle" font-size="11.5" fill="var(--tinta-suave)">Meta (${metrics.totalExigidos || '?'} cr.)</text>
      </svg>

      <div class="mountain-stats">
        <div class="sim-summary-box">
          <span class="text-xs text-muted">Avance completado</span>
          <strong>${pct.toFixed(1)}% (${metrics.totalAprobados} cr.)</strong>
        </div>
        <div class="sim-summary-box">
          <span class="text-xs text-muted">Falta para la cima</span>
          <strong>${remainingPct.toFixed(1)}% (${metrics.totalPendientes} cr.)</strong>
        </div>
        <div class="sim-summary-box">
          <span class="text-xs text-muted">Estado del ascenso</span>
          <strong>${escapeHtml(stageNote)}</strong>
        </div>
      </div>
    </div>
  `;
}

function renderEvolutionChart(timeline) {
  if (!timeline || timeline.length === 0) {
    return '<div class="empty-state">Sin datos suficientes para graficar.</div>';
  }
  const width = Math.max(620, timeline.length * 64 + 90);
  const height = 270;
  const padL = 46;
  const padR = 24;
  const padT = 26;
  const padB = 46;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const yMin = 0;
  const yMax = 5;
  const xFor = (i) =>
    timeline.length === 1 ? padL + innerW / 2 : padL + (i / (timeline.length - 1)) * innerW;
  const yFor = (v) => padT + innerH - ((v - yMin) / (yMax - yMin)) * innerH;

  const buildPath = (key) => {
    const pts = timeline
      .map((t, i) => (t[key] !== null ? [xFor(i), yFor(t[key]), t[key], t.period] : null))
      .filter(Boolean);
    if (pts.length === 0) return { d: '', pts: [] };
    const d = pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
    return { d, pts };
  };

  const papaLine = buildPath('papa');
  const paLine = buildPath('pa');
  const papiLine = buildPath('papi');

  const gridYs = [0, 1, 2, 3, 3.5, 4, 4.5, 5];

  return `
    <div class="chart-box">
      <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Evolución de PA, PAPA y PAPI por semestre">
        ${gridYs
          .map((g) => {
            const y = yFor(g);
            const isPass = g === 3;
            return `
              <line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}"
                stroke="${isPass ? 'var(--ladrillo)' : 'var(--reticula)'}"
                stroke-dasharray="${isPass ? '5 4' : ''}" stroke-width="${isPass ? '1.3' : '1'}" />
              <text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="var(--tinta-suave)">${g.toFixed(1)}</text>
            `;
          })
          .join('')}

        ${papiLine.d ? `<path d="${papiLine.d}" fill="none" stroke="var(--ocre)" stroke-width="2" stroke-dasharray="4 3" />` : ''}
        ${papaLine.d ? `<path d="${papaLine.d}" fill="none" stroke="var(--tinta-azul)" stroke-width="2.6" />` : ''}
        ${paLine.d ? `<path d="${paLine.d}" fill="none" stroke="var(--bosque)" stroke-width="2.6" />` : ''}

        ${papiLine.pts
          .map(
            (p) =>
              `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="var(--ocre)"><title>${p[3]}, PAPI: ${p[2].toFixed(2)}</title></circle>`
          )
          .join('')}
        ${papaLine.pts
          .map(
            (p) =>
              `<circle cx="${p[0]}" cy="${p[1]}" r="4.2" fill="var(--tinta-azul)" stroke="var(--hoja)" stroke-width="1.5"><title>${p[3]}, PAPA: ${p[2].toFixed(2)}</title></circle>`
          )
          .join('')}
        ${paLine.pts
          .map(
            (p) =>
              `<circle cx="${p[0]}" cy="${p[1]}" r="4.2" fill="var(--bosque)" stroke="var(--hoja)" stroke-width="1.5"><title>${p[3]}, PA: ${p[2].toFixed(2)}</title></circle>`
          )
          .join('')}

        ${timeline
          .map((t, i) => {
            const x = xFor(i);
            return `<text x="${x}" y="${height - 16}" text-anchor="middle" font-size="11" fill="var(--tinta-media)">${escapeHtml(t.period)}</text>`;
          })
          .join('')}
      </svg>
    </div>
    <div class="chart-legend">
      <span><span class="legend-swatch" style="background-color:var(--bosque)"></span>Promedio Académico (PA)</span>
      <span><span class="legend-swatch" style="background-color:var(--tinta-azul)"></span>P.A.P.A. acumulado</span>
      <span><span class="legend-swatch" style="background-color:var(--ocre)"></span>P.A.P.I. del periodo</span>
      <span><span class="legend-swatch" style="background-color:var(--ladrillo)"></span>Mínimo aprobatorio (3.0)</span>
    </div>
  `;
}

export function renderStatsView(container, app) {
  const { siaHistory, simulatorRows } = app.state;

  if (!siaHistory) {
    container.innerHTML = `
      <div class="onboarding-sheet">
        <div class="onboarding-inner">
          <div class="flex items-center justify-between wrap gap-12">
            <div>
              <h1 class="page-title">Registro académico del SIA</h1>
              <p class="card-subtitle">
                Calcula PA, P.A.P.A. y P.A.P.I. semestre a semestre, revisa tu avance por tipología y simula notas del próximo periodo sin enviar datos a servidores externos.
              </p>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" id="loadSampleHistoryBtn">Cargar ejemplo</button>
          </div>

          <ol class="steps-list">
            <li class="step-box"><strong>Abre tu historia</strong>Entra a Mi historia académica en el SIA.</li>
            <li class="step-box"><strong>Selecciona todo</strong>Presiona <code>Ctrl + A</code> sobre la página.</li>
            <li class="step-box"><strong>Copia el contenido</strong>Presiona <code>Ctrl + C</code> en tu computador.</li>
            <li class="step-box"><strong>Pega y analiza</strong>Usa <code>Ctrl + V</code> abajo y pulsa Analizar.</li>
          </ol>

          <textarea
            id="siaRawInput"
            class="sia-textarea"
            aria-label="Texto completo de la Historia Académica del SIA"
            placeholder="Pega aquí el texto completo de tu Historia Académica del SIA..."
          ></textarea>

          <div class="flex items-center justify-between wrap gap-12" style="margin-top:14px">
            <span class="text-xs text-muted">Compatible con SIA V. 4.4.0 en adelante. Los datos permanecen guardados solo en tu navegador.</span>
            <button type="button" class="btn btn-primary" id="parseSiaBtn">Analizar historia académica</button>
          </div>
        </div>
      </div>
    `;

    container.querySelector('#parseSiaBtn').addEventListener('click', () => {
      const raw = container.querySelector('#siaRawInput').value;
      try {
        const parsed = parseSiaHistory(raw);
        app.setSiaHistory(parsed);
        app.toast(`Historia cargada: ${parsed.courses.length} asignaturas`);
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });

    container.querySelector('#loadSampleHistoryBtn').addEventListener('click', () => {
      const sample = app.getSampleSiaText();
      container.querySelector('#siaRawInput').value = sample;
      try {
        const parsed = parseSiaHistory(sample);
        app.setSiaHistory(parsed);
        app.toast('Historia de ejemplo cargada para Ingeniería Física');
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });
    return;
  }

  const { meta, courses, creditSummary, summaryTotals, metrics } = siaHistory;
  const sim = simulateSemester(siaHistory, simulatorRows);
  const gradProj = computeGraduationProjections(siaHistory);
  const targetGrade = app.state.targetGradGrade ?? 4.0;
  const targetReq = computeRequiredAverageForTarget(siaHistory, targetGrade);
  const typologyEntries = Object.entries(creditSummary);
  const maxDist = Math.max(1, ...Object.values(metrics.gradeDistribution));

  const formatTargetMsg = (reqVal, maxVal, possible, alreadyMet) => {
    if (targetReq.pending <= 0) return 'No tienes créditos pendientes en el plan.';
    if (alreadyMet) {
      return `Ya la aseguras aprobando en 3.0 (llegarías al menos a ${maxVal >= targetGrade ? targetGrade.toFixed(2) : maxVal.toFixed(2)}).`;
    }
    if (!possible) {
      return `Inalcanzable con ${targetReq.pending} cr. pendientes (requiere ${reqVal.toFixed(2)}, tu techo es ${maxVal.toFixed(2)}).`;
    }
    return `Necesitas promediar ${reqVal.toFixed(2)} en tus ${targetReq.pending} créditos pendientes.`;
  };

  container.innerHTML = `
    <div class="card">
      <div class="flex items-center justify-between wrap gap-12">
        <div>
          <h1 class="page-title">${escapeHtml(meta.planName || 'Historia Académica UNAL')}</h1>
          <div class="meta-list" style="margin-top:6px">
            ${meta.planCode ? `<span>Plan <strong class="mono">${escapeHtml(meta.planCode)}</strong></span>` : ''}
            <span>${escapeHtml(meta.facultad || 'Universidad Nacional de Colombia')}</span>
            ${meta.estado ? `<span class="badge badge-green">${escapeHtml(meta.estado)}</span>` : ''}
            ${meta.cupo?.disponibles !== null ? `<span>Cupo disponible: <strong>${meta.cupo.disponibles} créditos</strong></span>` : ''}
            <span>${metrics.totalPeriods} semestres cursados</span>
          </div>
        </div>
        <div class="flex gap-8 wrap">
          <button type="button" class="btn btn-accent btn-sm" id="goPrereqsFromStatsBtn">Ver malla curricular</button>
          <button type="button" class="btn btn-secondary btn-sm" id="updateHistoryBtn">Actualizar historia</button>
          <button type="button" class="btn btn-danger btn-sm" id="clearHistoryBtn">Limpiar</button>
        </div>
      </div>
    </div>

    <div class="grid grid-5 mt-16">
      <div class="kpi-card">
        <span class="kpi-label">Promedio Académico (PA)</span>
        <span class="kpi-value">${metrics.pa.toFixed(2)}</span>
        <span class="kpi-sub">${meta.siaPA !== null ? `SIA oficial: ${meta.siaPA.toFixed(1)}` : `${metrics.paCredits} créd. vigentes`}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">P.A.P.A. acumulado</span>
        <span class="kpi-value">${metrics.papa.toFixed(2)}</span>
        <span class="kpi-sub">${meta.siaPAPA !== null ? `SIA oficial: ${meta.siaPAPA.toFixed(1)}` : `${metrics.papaCredits} créd. calificados`}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Último P.A.P.I.</span>
        <span class="kpi-value">${metrics.lastPapi.toFixed(2)}</span>
        <span class="kpi-sub">Periodo ${escapeHtml(metrics.lastPeriod || 'N/D')}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Avance de carrera</span>
        <span class="kpi-value">${metrics.avancePct.toFixed(1)}%</span>
        <span class="kpi-sub">${metrics.totalAprobados} de ${metrics.totalExigidos || '?'} créditos</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Créditos pendientes</span>
        <span class="kpi-value">${metrics.totalPendientes}</span>
        <span class="kpi-sub">${metrics.approvedCount} aprobadas, ${metrics.failedCount} reprobadas</span>
      </div>
    </div>

    <!-- Montañita de avance + Proyección máxima de PAPA y PA -->
    <div class="grid grid-2 mt-16">
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Ascenso hacia el grado</h2>
            <p class="card-subtitle">Tu porcentaje de avance sobre la ladera según los créditos aprobados del plan</p>
          </div>
          <span class="badge badge-green">${metrics.avancePct.toFixed(1)}% completado</span>
        </div>
        ${renderMountainProgress(metrics)}
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Techo académico al graduarte</h2>
            <p class="card-subtitle">
              Máximo y mínimo posible usando tus <strong>${gradProj.pendingCredits} créditos pendientes</strong>${gradProj.unpassedFailedCredits > 0 ? ` (incluye retomar ${gradProj.unpassedFailedCredits} cr. reprobados para el PA)` : ''}
            </p>
          </div>
        </div>

        <div class="grid grid-2" style="margin-bottom:14px">
          <div class="sim-summary-box">
            <span class="text-xs text-muted">P.A.P.A. máximo alcanzable</span>
            <strong style="font-size:24px;color:var(--tinta-azul)">${gradProj.maxPapa.toFixed(2)}</strong>
            <span class="text-xs text-muted">Actual ${metrics.papa.toFixed(2)} (piso en 3.0: ${gradProj.minPapa.toFixed(2)})</span>
          </div>
          <div class="sim-summary-box">
            <span class="text-xs text-muted">PA máximo alcanzable</span>
            <strong style="font-size:24px;color:var(--bosque)">${gradProj.maxPa.toFixed(2)}</strong>
            <span class="text-xs text-muted">Actual ${metrics.pa.toFixed(2)} (piso en 3.0: ${gradProj.minPa.toFixed(2)})</span>
          </div>
        </div>

        <div class="target-box">
          <div class="flex items-center justify-between wrap gap-8" style="margin-bottom:8px">
            <label for="targetGradInput" class="text-sm"><strong>¿Con cuánto promedio te quieres graduar?</strong></label>
            <div class="flex items-center gap-8">
              <input type="number" id="targetGradInput" min="3.0" max="5.0" step="0.1" value="${targetGrade.toFixed(1)}" style="width:76px;padding:5px 8px" />
              <button type="button" class="btn btn-ghost btn-xs target-preset" data-val="3.8">3.8</button>
              <button type="button" class="btn btn-ghost btn-xs target-preset" data-val="4.0">4.0</button>
              <button type="button" class="btn btn-ghost btn-xs target-preset" data-val="4.2">4.2</button>
              <button type="button" class="btn btn-ghost btn-xs target-preset" data-val="4.5">4.5</button>
            </div>
          </div>
          <div class="text-xs" style="display:flex;flex-direction:column;gap:4px">
            <div>
              <strong>Para P.A.P.A. de ${targetGrade.toFixed(1)}:</strong>
              <span style="color:${targetReq.papaPossible ? 'var(--bosque)' : 'var(--ladrillo)'}">
                ${escapeHtml(formatTargetMsg(targetReq.reqForPapa, gradProj.maxPapa, targetReq.papaPossible, targetReq.papaAlreadyMet))}
              </span>
            </div>
            <div>
              <strong>Para PA de ${targetGrade.toFixed(1)}:</strong>
              <span style="color:${targetReq.paPossible ? 'var(--bosque)' : 'var(--ladrillo)'}">
                ${escapeHtml(formatTargetMsg(targetReq.reqForPa, gradProj.maxPa, targetReq.paPossible, targetReq.paAlreadyMet))}
              </span>
            </div>
          </div>
        </div>

        <div class="table-wrap" style="margin-top:12px">
          <table class="data-table">
            <thead>
              <tr>
                <th>Escenario en lo que falta</th>
                <th>P.A.P.A. final</th>
                <th>PA final</th>
              </tr>
            </thead>
            <tbody>
              ${gradProj.scenarios
                .map(
                  (sc) => `
                  <tr>
                    <td>${escapeHtml(sc.label)}</td>
                    <td><strong>${sc.papa.toFixed(2)}</strong></td>
                    <td><strong>${sc.pa.toFixed(2)}</strong></td>
                  </tr>
                `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <div class="grid grid-2 mt-16">
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Evolución semestre a semestre</h2>
            <p class="card-subtitle">Trayectoria de PA, P.A.P.A. y P.A.P.I. desde ${escapeHtml(metrics.timeline[0]?.period || '')} hasta ${escapeHtml(metrics.lastPeriod || '')}</p>
          </div>
        </div>
        ${renderEvolutionChart(metrics.timeline)}
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Avance por tipología</h2>
            <p class="card-subtitle">Créditos aprobados frente a los exigidos por el plan de estudios</p>
          </div>
          ${summaryTotals['TOTAL']?.inscritos ? `<span class="badge badge-blue">Inscritos: ${summaryTotals['TOTAL'].inscritos} cr.</span>` : ''}
        </div>
        <div>
          ${typologyEntries
            .map(([key, val]) => {
              const pct = val.exigidos > 0 ? Math.min(100, Math.round((val.aprobados / val.exigidos) * 100)) : 100;
              const color = TYPOLOGY_COLORS[key] || 'var(--bosque)';
              return `
                <div class="progress-row">
                  <div class="progress-row-head">
                    <span>${escapeHtml(TYPOLOGY_LABELS[key] || key)}</span>
                    <span class="mono text-xs">
                      <strong>${val.aprobados}</strong>/${val.exigidos} cr.
                      ${val.pendientes > 0 ? `<span class="text-muted">(faltan ${val.pendientes})</span>` : `<span style="color:var(--bosque)">Completa</span>`}
                    </span>
                  </div>
                  <div class="progress-track">
                    <div class="progress-fill" style="width:${pct}%;background-color:${color}"></div>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    </div>

    <div class="grid grid-2 mt-16">
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Simulador de P.A.P.A., PA y P.A.P.I.</h2>
            <p class="card-subtitle">Agrega materias del próximo periodo; si escribes el código de una materia reprobada, recalcula tu PA.</p>
          </div>
          <div class="flex gap-8">
            <button type="button" class="btn btn-secondary btn-xs" id="importKairosToSimBtn">Traer de Kairos</button>
            <button type="button" class="btn btn-primary btn-xs" id="addSimRowBtn">Agregar fila</button>
          </div>
        </div>

        <div class="grid grid-3" style="margin-bottom:14px">
          <div class="sim-summary-box">
            <span class="text-xs text-muted">P.A.P.I. proyectado</span>
            <strong class="mono" style="font-size:21px;color:var(--ocre)">${sim.projectedPapi.toFixed(2)}</strong>
            <span class="text-xs text-muted">${sim.simCredits} créditos simulados</span>
          </div>
          <div class="sim-summary-box">
            <span class="text-xs text-muted">Nuevo P.A.P.A.</span>
            <strong class="mono" style="font-size:21px;color:var(--tinta-azul)">${sim.projectedPapa.toFixed(2)}</strong>
            <span class="text-xs mono" style="color:${sim.deltaPapa >= 0 ? 'var(--bosque)' : 'var(--ladrillo)'}">
              ${sim.deltaPapa >= 0 ? '+' : ''}${sim.deltaPapa.toFixed(3)}
            </span>
          </div>
          <div class="sim-summary-box">
            <span class="text-xs text-muted">Nuevo PA</span>
            <strong class="mono" style="font-size:21px;color:var(--bosque)">${sim.projectedPa.toFixed(2)}</strong>
            <span class="text-xs mono" style="color:${sim.deltaPa >= 0 ? 'var(--bosque)' : 'var(--ladrillo)'}">
              ${sim.deltaPa >= 0 ? '+' : ''}${sim.deltaPa.toFixed(3)}
            </span>
          </div>
        </div>

        <div id="simRowsContainer">
          ${simulatorRows
            .map(
              (row, i) => `
              <div class="sim-row" data-idx="${i}">
                <input type="text" class="sim-code" value="${escapeHtml(row.code || '')}" placeholder="Código" aria-label="Código asignatura" />
                <input type="text" class="sim-name" value="${escapeHtml(row.name || '')}" placeholder="Nombre asignatura" aria-label="Nombre asignatura" />
                <input type="number" class="sim-credits" min="1" max="12" value="${row.credits}" placeholder="Créd." aria-label="Créditos" />
                <input type="number" class="sim-grade" min="0" max="5" step="0.1" value="${row.grade}" placeholder="Nota" aria-label="Nota proyectada" />
                <button type="button" class="btn btn-danger btn-xs sim-remove" aria-label="Quitar fila">Quitar</button>
              </div>
            `
            )
            .join('')}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Distribución de notas</h2>
            <p class="card-subtitle">Conteo de asignaturas con calificación numérica</p>
          </div>
        </div>
        <div>
          ${Object.entries(metrics.gradeDistribution)
            .map(([bucket, count]) => {
              const pct = Math.round((count / maxDist) * 100);
              const color = bucket.startsWith('0.0')
                ? 'var(--ladrillo)'
                : bucket.startsWith('3.0')
                ? 'var(--ocre)'
                : bucket.startsWith('3.5')
                ? 'var(--tinta-azul)'
                : 'var(--bosque)';
              return `
                <div class="progress-row">
                  <div class="progress-row-head">
                    <span class="mono">${bucket}</span>
                    <span><strong>${count}</strong> asignaturas</span>
                  </div>
                  <div class="progress-track">
                    <div class="progress-fill" style="width:${pct}%;background-color:${color}"></div>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
        <div class="grid grid-2" style="margin-top:14px">
          <div class="sim-summary-box">
            <span class="text-xs text-muted">Calificación más alta</span>
            <strong>${metrics.bestCourse ? `${escapeHtml(metrics.bestCourse.name)} (${metrics.bestCourse.grade.toFixed(1)})` : 'Sin datos'}</strong>
          </div>
          <div class="sim-summary-box">
            <span class="text-xs text-muted">Calificación más baja</span>
            <strong>${metrics.worstCourse ? `${escapeHtml(metrics.worstCourse.name)} (${metrics.worstCourse.grade.toFixed(1)})` : 'Sin datos'}</strong>
          </div>
        </div>
      </div>
    </div>

    <div class="card mt-16">
      <div class="card-header">
        <div>
          <h2 class="card-title">Historial completo de asignaturas</h2>
          <p class="card-subtitle">${courses.length} registros leídos desde tu historia académica</p>
        </div>
        <div class="flex gap-8 wrap">
          <input type="search" id="histSearch" placeholder="Buscar por código o nombre..." style="min-width:220px" aria-label="Buscar asignatura en el historial" />
          <select id="histStatusFilter" aria-label="Filtrar por estado">
            <option value="ALL">Todos los estados</option>
            <option value="APROBADA">Solo aprobadas</option>
            <option value="REPROBADA">Solo reprobadas</option>
          </select>
          <select id="histTypologyFilter" aria-label="Filtrar por tipología">
            <option value="ALL">Todas las tipologías</option>
            ${Object.keys(creditSummary)
              .map((k) => `<option value="${escapeHtml(k)}">${escapeHtml(TYPOLOGY_LABELS[k] || k)}</option>`)
              .join('')}
          </select>
        </div>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Periodo</th>
              <th>Código</th>
              <th>Asignatura</th>
              <th>Créditos</th>
              <th>Tipología</th>
              <th>Nota</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody id="histTableBody"></tbody>
        </table>
      </div>
    </div>
  `;

  container.querySelector('#clearHistoryBtn').addEventListener('click', () => {
    app.clearSiaHistory();
    app.toast('Historia académica eliminada de este navegador');
  });

  container.querySelector('#updateHistoryBtn').addEventListener('click', () => {
    app.openModal(
      'Actualizar Historia Académica SIA',
      `
        <p class="text-sm text-muted" style="margin-top:0">Pega el contenido completo (Ctrl+A y Ctrl+C) de tu Historia Académica en el SIA:</p>
        <textarea id="modalSiaInput" class="sia-textarea" placeholder="Pega aquí tu Historia Académica..."></textarea>
        <div class="flex justify-between items-center" style="margin-top:12px">
          <span class="text-xs text-muted">Se almacena únicamente en tu navegador.</span>
          <button type="button" class="btn btn-primary" id="modalParseSiaBtn">Actualizar</button>
        </div>
      `
    );
    document.querySelector('#modalParseSiaBtn').addEventListener('click', () => {
      try {
        const parsed = parseSiaHistory(document.querySelector('#modalSiaInput').value);
        app.setSiaHistory(parsed);
        app.closeModal();
        app.toast(`Historia actualizada (${parsed.courses.length} asignaturas)`);
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });
  });

  container.querySelector('#goPrereqsFromStatsBtn').addEventListener('click', () => {
    app.switchTab('prereqs');
  });

  // Wire graduation target calculator
  const targetInput = container.querySelector('#targetGradInput');
  if (targetInput) {
    targetInput.addEventListener('change', (e) => {
      app.setTargetGradGrade(e.target.value);
    });
  }
  container.querySelectorAll('.target-preset').forEach((btn) => {
    btn.addEventListener('click', () => {
      app.setTargetGradGrade(btn.dataset.val);
    });
  });

  const syncSimulator = () => {
    const rows = [...container.querySelectorAll('#simRowsContainer .sim-row')].map((el) => ({
      code: el.querySelector('.sim-code').value.trim(),
      name: el.querySelector('.sim-name').value.trim(),
      credits: Number(el.querySelector('.sim-credits').value) || 0,
      grade: Number(el.querySelector('.sim-grade').value),
    }));
    app.setSimulatorRows(rows, false);
    renderStatsView(container, app);
  };

  container.querySelector('#addSimRowBtn').addEventListener('click', () => {
    app.setSimulatorRows([
      ...app.state.simulatorRows,
      { code: '', name: `Asignatura ${app.state.simulatorRows.length + 1}`, credits: 3, grade: 4.0 },
    ]);
    renderStatsView(container, app);
  });

  container.querySelector('#importKairosToSimBtn').addEventListener('click', () => {
    const active = app.state.kairosSubjects.filter((s) => s.enabled !== false);
    if (active.length === 0) {
      app.toast('Primero agrega materias en el Armador Kairos', 'warn');
      return;
    }
    app.setSimulatorRows(
      active.slice(0, 10).map((s) => ({
        code: s.code,
        name: s.name,
        credits: s.credits || 3,
        grade: 4.0,
      }))
    );
    renderStatsView(container, app);
    app.toast(`Importadas ${Math.min(active.length, 10)} materias desde Kairos`);
  });

  container.querySelectorAll('#simRowsContainer .sim-row').forEach((rowEl) => {
    rowEl.querySelectorAll('input').forEach((inp) => {
      inp.addEventListener('change', syncSimulator);
    });
    rowEl.querySelector('.sim-remove').addEventListener('click', () => {
      const idx = Number(rowEl.dataset.idx);
      const next = app.state.simulatorRows.filter((_, i) => i !== idx);
      app.setSimulatorRows(next);
      renderStatsView(container, app);
    });
  });

  const renderTable = () => {
    const q = (container.querySelector('#histSearch').value || '').toLowerCase().trim();
    const st = container.querySelector('#histStatusFilter').value;
    const tp = container.querySelector('#histTypologyFilter').value;
    const filtered = courses.filter((c) => {
      if (st !== 'ALL' && c.status !== st) return false;
      if (tp !== 'ALL' && c.typology !== tp) return false;
      if (q && !c.name.toLowerCase().includes(q) && !c.code.toLowerCase().includes(q)) return false;
      return true;
    });

    container.querySelector('#histTableBody').innerHTML = filtered
      .map(
        (c) => `
        <tr>
          <td class="mono">${escapeHtml(c.period)}</td>
          <td class="mono">${escapeHtml(c.code)}</td>
          <td><strong>${escapeHtml(c.name)}</strong></td>
          <td class="mono">${c.credits}</td>
          <td><span class="badge badge-muted">${escapeHtml(c.typology)}</span></td>
          <td class="mono"><strong>${c.grade !== null ? c.grade.toFixed(1) : 'AP'}</strong></td>
          <td>
            <span class="badge ${c.passed ? 'badge-green' : 'badge-red'}">${escapeHtml(c.status)}</span>
          </td>
        </tr>
      `
      )
      .join('');
  };

  container.querySelector('#histSearch').addEventListener('input', renderTable);
  container.querySelector('#histStatusFilter').addEventListener('change', renderTable);
  container.querySelector('#histTypologyFilter').addEventListener('change', renderTable);
  renderTable();
}
