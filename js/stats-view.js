/**
 * Amigo UNAL - Vista de Estadísticas Académicas SIA y Simulador de PAPA, PA y PAPI
 */

import {
  parseSiaHistory,
  simulateSemester,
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
  const typologyEntries = Object.entries(creditSummary);
  const maxDist = Math.max(1, ...Object.values(metrics.gradeDistribution));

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
