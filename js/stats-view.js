/**
 * Amigo UNAL - Vista de Estadísticas Académicas SIA + Simulador de PAPA/PA/PAPI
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
        <!-- Grid lines -->
        ${gridYs
          .map((g) => {
            const y = yFor(g);
            const isPass = g === 3;
            return `
              <line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}"
                stroke="${isPass ? 'rgba(239,68,68,0.45)' : 'rgba(148,163,184,0.16)'}"
                stroke-dasharray="${isPass ? '5 4' : ''}" stroke-width="1" />
              <text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="var(--text-dim)">${g.toFixed(1)}</text>
            `;
          })
          .join('')}

        <!-- PAPI Bars / Line -->
        ${papiLine.d ? `<path d="${papiLine.d}" fill="none" stroke="#f59e0b" stroke-width="2" stroke-dasharray="4 3" opacity="0.9" />` : ''}
        <!-- PAPA Line -->
        ${papaLine.d ? `<path d="${papaLine.d}" fill="none" stroke="#3b82f6" stroke-width="2.8" />` : ''}
        <!-- PA Line -->
        ${paLine.d ? `<path d="${paLine.d}" fill="none" stroke="#10b981" stroke-width="2.8" />` : ''}

        <!-- Points -->
        ${papiLine.pts
          .map(
            (p) =>
              `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="#f59e0b"><title>${p[3]} · PAPI: ${p[2].toFixed(2)}</title></circle>`
          )
          .join('')}
        ${papaLine.pts
          .map(
            (p) =>
              `<circle cx="${p[0]}" cy="${p[1]}" r="4.2" fill="#3b82f6" stroke="var(--bg-card)" stroke-width="1.5"><title>${p[3]} · PAPA: ${p[2].toFixed(2)}</title></circle>`
          )
          .join('')}
        ${paLine.pts
          .map(
            (p) =>
              `<circle cx="${p[0]}" cy="${p[1]}" r="4.2" fill="#10b981" stroke="var(--bg-card)" stroke-width="1.5"><title>${p[3]} · PA: ${p[2].toFixed(2)}</title></circle>`
          )
          .join('')}

        <!-- X Axis Labels -->
        ${timeline
          .map((t, i) => {
            const x = xFor(i);
            return `<text x="${x}" y="${height - 16}" text-anchor="middle" font-size="11" fill="var(--text-muted)">${escapeHtml(t.period)}</text>`;
          })
          .join('')}
      </svg>
    </div>
    <div class="flex items-center gap-12 wrap text-xs text-muted" style="margin-top:8px">
      <span><span style="color:#10b981;font-weight:800">●</span> Promedio Académico (PA)</span>
      <span><span style="color:#3b82f6;font-weight:800">●</span> P.A.P.A. Acumulado</span>
      <span><span style="color:#f59e0b;font-weight:800">●</span> P.A.P.I. del Semestre</span>
      <span><span style="color:#ef4444;font-weight:800">---</span> Nota mínima aprobatoria (3.0)</span>
    </div>
  `;
}

export function renderStatsView(container, app) {
  const { siaHistory, simulatorRows } = app.state;

  if (!siaHistory) {
    container.innerHTML = `
      <div class="hero-box">
        <div class="flex items-center justify-between wrap gap-12">
          <div>
            <span class="badge badge-green">100% Local · Sin servidores caídos</span>
            <h1 style="margin:8px 0 4px;font-size:24px;letter-spacing:-0.4px">Estadísticas Académicas del SIA</h1>
            <p class="card-subtitle">
              Analiza tu progreso en la UNAL al instante: <strong>PA, P.A.P.A., P.A.P.I.</strong> por semestre, avance porcentual por tipología, historial filtrable y <strong>simulador de notas</strong>. Todo se calcula en tu navegador.
            </p>
          </div>
          <div class="flex gap-8 wrap">
            <button class="btn btn-secondary btn-sm" id="loadSampleHistoryBtn">✨ Probar con ejemplo</button>
          </div>
        </div>

        <div class="steps-inline">
          <div class="step-chip"><strong>Paso 1</strong>Abre "Mi historia académica" en el SIA UNAL.</div>
          <div class="step-chip"><strong>Paso 2</strong>Presiona <code>Ctrl + A</code> para seleccionar todo.</div>
          <div class="step-chip"><strong>Paso 3</strong>Presiona <code>Ctrl + C</code> para copiar.</div>
          <div class="step-chip"><strong>Paso 4</strong>Pega abajo (<code>Ctrl + V</code>) y haz clic en Analizar.</div>
        </div>

        <textarea
          id="siaRawInput"
          class="sia-textarea"
          placeholder="Pega aquí todo el texto de tu Historia Académica del SIA (Ctrl+A y Ctrl+C)..."
        ></textarea>

        <div class="flex items-center justify-between wrap gap-12" style="margin-top:12px">
          <span class="text-xs text-muted">Soporta SIA V. 4.4.0+ (Sede Medellín y todas las sedes UNAL). Se guarda solo en tu <code>localStorage</code>.</span>
          <button class="btn btn-primary" id="parseSiaBtn">📊 Analizar Historia Académica</button>
        </div>
      </div>
    `;

    container.querySelector('#parseSiaBtn').addEventListener('click', () => {
      const raw = container.querySelector('#siaRawInput').value;
      try {
        const parsed = parseSiaHistory(raw);
        app.setSiaHistory(parsed);
        app.toast(`Historia cargada: ${parsed.courses.length} asignaturas (${parsed.meta.planName || 'Plan UNAL'})`);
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
        app.toast('Historia de ejemplo cargada (Ingeniería Física - Sede Medellín)');
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });
    return;
  }

  const { meta, courses, creditSummary, summaryTotals, metrics } = siaHistory;
  const sim = simulateSemester(siaHistory, simulatorRows);

  // Build typology rows
  const typologyEntries = Object.entries(creditSummary);
  const maxDist = Math.max(1, ...Object.values(metrics.gradeDistribution));

  container.innerHTML = `
    <!-- Plan Header -->
    <div class="card">
      <div class="flex items-center justify-between wrap gap-12">
        <div>
          <div class="flex items-center gap-8 wrap">
            <span class="badge badge-green">${escapeHtml(meta.planCode || 'UNAL')}</span>
            <h2 style="margin:0;font-size:20px">${escapeHtml(meta.planName || 'Historia Académica UNAL')}</h2>
            ${meta.estado ? `<span class="badge badge-blue">${escapeHtml(meta.estado)}</span>` : ''}
          </div>
          <p class="card-subtitle">
            ${escapeHtml(meta.facultad || 'Universidad Nacional de Colombia')}
            ${meta.cupo?.disponibles !== null ? ` · Cupo disponible: <strong>${meta.cupo.disponibles} créditos</strong>` : ''}
            ${meta.cupo?.adicionales !== null ? ` · Adicionales: ${meta.cupo.adicionales}` : ''}
            · ${metrics.totalPeriods} semestres cursados
          </p>
        </div>
        <div class="flex gap-8 wrap">
          <button class="btn btn-accent btn-sm" id="goPrereqsFromStatsBtn">🕸️ Ver mi Malla</button>
          <button class="btn btn-secondary btn-sm" id="updateHistoryBtn">🔄 Actualizar SIA</button>
          <button class="btn btn-danger btn-sm" id="clearHistoryBtn">🗑️ Limpiar</button>
        </div>
      </div>
    </div>

    <!-- KPI Row -->
    <div class="grid grid-5 mt-16">
      <div class="kpi-card" style="--kpi-accent:#10b981">
        <span class="kpi-label">Promedio Académico (PA)</span>
        <span class="kpi-value">${metrics.pa.toFixed(2)}</span>
        <span class="kpi-sub">${meta.siaPA !== null ? `SIA oficial: ${meta.siaPA.toFixed(1)}` : `${metrics.paCredits} créd. vigentes`}</span>
      </div>
      <div class="kpi-card" style="--kpi-accent:#3b82f6">
        <span class="kpi-label">P.A.P.A. Acumulado</span>
        <span class="kpi-value">${metrics.papa.toFixed(2)}</span>
        <span class="kpi-sub">${meta.siaPAPA !== null ? `SIA oficial: ${meta.siaPAPA.toFixed(1)}` : `${metrics.papaCredits} créd. calificados`}</span>
      </div>
      <div class="kpi-card" style="--kpi-accent:#f59e0b">
        <span class="kpi-label">Último P.A.P.I.</span>
        <span class="kpi-value">${metrics.lastPapi.toFixed(2)}</span>
        <span class="kpi-sub">Periodo ${escapeHtml(metrics.lastPeriod || '-')}</span>
      </div>
      <div class="kpi-card" style="--kpi-accent:#8b5cf6">
        <span class="kpi-label">Avance de Carrera</span>
        <span class="kpi-value">${metrics.avancePct.toFixed(1)}%</span>
        <span class="kpi-sub">${metrics.totalAprobados} / ${metrics.totalExigidos || '?'} créditos</span>
      </div>
      <div class="kpi-card" style="--kpi-accent:#06b6d4">
        <span class="kpi-label">Créditos Pendientes</span>
        <span class="kpi-value">${metrics.totalPendientes}</span>
        <span class="kpi-sub">Aprobadas: ${metrics.approvedCount} · Reprobadas: ${metrics.failedCount}</span>
      </div>
    </div>

    <!-- Evolution + Typology Progress -->
    <div class="grid grid-2 mt-16">
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">📈 Evolución Semestre a Semestre</h3>
            <p class="card-subtitle">Trayectoria de PA, P.A.P.A. y P.A.P.I. desde ${escapeHtml(metrics.timeline[0]?.period || '')} hasta ${escapeHtml(metrics.lastPeriod || '')}</p>
          </div>
        </div>
        ${renderEvolutionChart(metrics.timeline)}
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">🎯 Avance por Tipología</h3>
            <p class="card-subtitle">Créditos aprobados vs exigidos en tu plan de estudios</p>
          </div>
          ${summaryTotals['TOTAL']?.inscritos ? `<span class="badge badge-blue">Inscritos: ${summaryTotals['TOTAL'].inscritos} cr.</span>` : ''}
        </div>
        <div>
          ${typologyEntries
            .map(([key, val]) => {
              const pct = val.exigidos > 0 ? Math.min(100, Math.round((val.aprobados / val.exigidos) * 100)) : 100;
              const color = TYPOLOGY_COLORS[key] || '#10b981';
              return `
                <div class="progress-row">
                  <div class="progress-row-head">
                    <span>${escapeHtml(TYPOLOGY_LABELS[key] || key)}</span>
                    <span class="mono text-xs">
                      <strong>${val.aprobados}</strong>/${val.exigidos} cr.
                      ${val.pendientes > 0 ? `<span class="text-muted">(faltan ${val.pendientes})</span>` : `<span style="color:var(--primary)">✓ Completa</span>`}
                    </span>
                  </div>
                  <div class="progress-track">
                    <div class="progress-fill" style="width:${pct}%;background:${color}"></div>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    </div>

    <!-- PAPA/PAPI Simulator + Grade Distribution -->
    <div class="grid grid-2 mt-16">
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">🧮 Calculadora y Simulador de P.A.P.A. / PA / P.A.P.I.</h3>
            <p class="card-subtitle">Proyecta tus notas del próximo semestre (si pones el código de una materia reprobada, recalcula tu PA real)</p>
          </div>
          <div class="flex gap-8">
            <button class="btn btn-secondary btn-xs" id="importKairosToSimBtn" title="Traer materias cargadas en el Armador Kairos">📥 Traer de Kairos</button>
            <button class="btn btn-primary btn-xs" id="addSimRowBtn">+ Materia</button>
          </div>
        </div>

        <div class="grid grid-3" style="margin-bottom:14px">
          <div class="step-chip">
            <span class="text-xs text-muted">P.A.P.I. Proyectado</span>
            <strong style="font-size:20px;color:#f59e0b">${sim.projectedPapi.toFixed(2)}</strong>
            <span class="text-xs text-muted">${sim.simCredits} créditos sim.</span>
          </div>
          <div class="step-chip">
            <span class="text-xs text-muted">Nuevo P.A.P.A.</span>
            <strong style="font-size:20px;color:#3b82f6">${sim.projectedPapa.toFixed(2)}</strong>
            <span class="text-xs" style="color:${sim.deltaPapa >= 0 ? 'var(--primary)' : 'var(--danger)'}">
              ${sim.deltaPapa >= 0 ? '+' : ''}${sim.deltaPapa.toFixed(3)}
            </span>
          </div>
          <div class="step-chip">
            <span class="text-xs text-muted">Nuevo PA</span>
            <strong style="font-size:20px;color:#10b981">${sim.projectedPa.toFixed(2)}</strong>
            <span class="text-xs" style="color:${sim.deltaPa >= 0 ? 'var(--primary)' : 'var(--danger)'}">
              ${sim.deltaPa >= 0 ? '+' : ''}${sim.deltaPa.toFixed(3)}
            </span>
          </div>
        </div>

        <div id="simRowsContainer">
          ${simulatorRows
            .map(
              (row, i) => `
              <div class="sim-row" data-idx="${i}">
                <input type="text" class="sim-code" value="${escapeHtml(row.code || '')}" placeholder="Código (opc.)" />
                <input type="text" class="sim-name" value="${escapeHtml(row.name || '')}" placeholder="Nombre asignatura" />
                <input type="number" class="sim-credits" min="1" max="12" value="${row.credits}" placeholder="Créd." />
                <input type="number" class="sim-grade" min="0" max="5" step="0.1" value="${row.grade}" placeholder="Nota" />
                <button class="btn btn-danger btn-xs sim-remove" title="Quitar">✕</button>
              </div>
            `
            )
            .join('')}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">🏅 Distribución de Notas y Destacados</h3>
            <p class="card-subtitle">Resumen de tus asignaturas con calificación numérica</p>
          </div>
        </div>
        <div>
          ${Object.entries(metrics.gradeDistribution)
            .map(([bucket, count]) => {
              const pct = Math.round((count / maxDist) * 100);
              const color = bucket.startsWith('0.0')
                ? '#ef4444'
                : bucket.startsWith('3.0')
                ? '#f59e0b'
                : bucket.startsWith('3.5')
                ? '#3b82f6'
                : '#10b981';
              return `
                <div class="progress-row">
                  <div class="progress-row-head">
                    <span class="mono">${bucket}</span>
                    <span><strong>${count}</strong> materias</span>
                  </div>
                  <div class="progress-track">
                    <div class="progress-fill" style="width:${pct}%;background:${color}"></div>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
        <div class="grid grid-2" style="margin-top:14px">
          <div class="step-chip">
            <strong>Mejor nota</strong>
            ${metrics.bestCourse ? `${escapeHtml(metrics.bestCourse.name)} (<span class="mono">${metrics.bestCourse.grade.toFixed(1)}</span>)` : '-'}
          </div>
          <div class="step-chip">
            <strong>Por mejorar / Retomar</strong>
            ${metrics.worstCourse ? `${escapeHtml(metrics.worstCourse.name)} (<span class="mono">${metrics.worstCourse.grade.toFixed(1)}</span>)` : '-'}
          </div>
        </div>
      </div>
    </div>

    <!-- Searchable History Table -->
    <div class="card mt-16">
      <div class="card-header">
        <div>
          <h3 class="card-title">📋 Historial Completo de Asignaturas (${courses.length})</h3>
        </div>
        <div class="flex gap-8 wrap">
          <input type="search" id="histSearch" placeholder="Buscar por código o nombre..." style="min-width:220px" />
          <select id="histStatusFilter">
            <option value="ALL">Todos los estados</option>
            <option value="APROBADA">Solo Aprobadas</option>
            <option value="REPROBADA">Solo Reprobadas</option>
          </select>
          <select id="histTypologyFilter">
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
              <th>Créd.</th>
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

  // Wire top buttons
  container.querySelector('#clearHistoryBtn').addEventListener('click', () => {
    app.clearSiaHistory();
    app.toast('Historia académica eliminada de este navegador');
  });

  container.querySelector('#updateHistoryBtn').addEventListener('click', () => {
    app.openModal(
      'Actualizar Historia Académica SIA',
      `
        <p class="text-sm text-muted" style="margin-top:0">Pega de nuevo todo el contenido (Ctrl+A y Ctrl+C) de tu Historia Académica en el SIA:</p>
        <textarea id="modalSiaInput" class="sia-textarea" placeholder="Pega aquí tu Historia Académica..."></textarea>
        <div class="flex justify-between items-center" style="margin-top:12px">
          <span class="text-xs text-muted">Se guarda localmente en tu navegador.</span>
          <button class="btn btn-primary" id="modalParseSiaBtn">Actualizar</button>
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

  // Wire Simulator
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
    app.toast(`Importadas ${Math.min(active.length, 10)} materias desde Kairos al simulador`);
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

  // Wire History Table Filter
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
