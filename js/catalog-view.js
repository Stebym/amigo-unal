/**
 * Amigo UNAL - Explorador del Catálogo SIA Sede Medellín y Cupos
 */

import { DAYS, formatHour, normalizeDayIndex } from './kairos-engine.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatSessions(sessions) {
  if (!sessions || sessions.length === 0) return 'Horario por definir';
  return sessions
    .map((s) => {
      const d = DAYS[typeof s.day === 'number' ? s.day : normalizeDayIndex(s.day)]?.short || '?';
      return `${d} ${formatHour(s.start)}-${formatHour(s.end)}${s.room ? ` · ${s.room}` : ''}`;
    })
    .join('<br/>');
}

function seatBadge(cupos) {
  if (cupos === null || cupos === undefined) return '<span class="badge badge-muted">N/D</span>';
  if (cupos <= 0) return '<span class="badge badge-red">0 cupos</span>';
  if (cupos <= 5) return `<span class="badge badge-amber">${cupos} cupos</span>`;
  return `<span class="badge badge-green">${cupos} cupos</span>`;
}

export function renderCatalogView(container, app) {
  const { catalog, planes, metadata, catalogFilters, kairosSubjects } = app.state;
  const loadedCodes = new Set(kairosSubjects.map((s) => s.code));
  const courses = catalog?.courses || [];

  const faculties = [...new Set((planes?.planes || []).map((p) => p.facultad))].sort();
  const filteredPlanes = (planes?.planes || []).filter(
    (p) => !catalogFilters.facultad || catalogFilters.facultad === 'ALL' || p.facultad === catalogFilters.facultad
  );

  // Filter courses
  const q = (catalogFilters.query || '').toLowerCase().trim();
  const filtered = courses.filter((c) => {
    if (catalogFilters.facultad && catalogFilters.facultad !== 'ALL') {
      const courseFacs = c.facultades || [];
      if (!courseFacs.includes(catalogFilters.facultad)) return false;
    }
    if (catalogFilters.plan && catalogFilters.plan !== 'ALL') {
      const coursePlans = c.planes || [];
      if (!coursePlans.includes(catalogFilters.plan)) return false;
    }
    if (catalogFilters.typology && catalogFilters.typology !== 'ALL') {
      if ((c.tipologia || '').toUpperCase() !== catalogFilters.typology) return false;
    }
    if (catalogFilters.onlySeats) {
      const totalOpen = (c.groups || []).reduce((acc, g) => acc + (g.cupos > 0 ? g.cupos : 0), 0);
      if (totalOpen <= 0) return false;
    }
    if (q) {
      const inBasic = c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q);
      const inTeacher = (c.groups || []).some((g) => (g.teacher || '').toLowerCase().includes(q));
      if (!inBasic && !inTeacher) return false;
    }
    return true;
  });

  const pageSize = 24;
  const page = Math.max(1, catalogFilters.page || 1);
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const slice = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const totalSeatsVisible = filtered.reduce(
    (sum, c) => sum + (c.groups || []).reduce((s, g) => s + (g.cupos > 0 ? g.cupos : 0), 0),
    0
  );

  container.innerHTML = `
    <div class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">📚 Catálogo SIA · Sede Medellín (Pregrados)</h2>
          <p class="card-subtitle">
            Sincronizado automáticamente vía GitHub Actions desde <code>sia.unal.edu.co/Catalogo</code>.
            ${metadata?.updated_at ? `Último corte: <strong>${escapeHtml(metadata.updated_at)}</strong>` : ''}
            ${metadata?.periodo ? ` · Periodo <strong>${escapeHtml(metadata.periodo)}</strong>` : ''}
          </p>
        </div>
        <div class="flex gap-8 wrap">
          <span class="badge badge-blue">${filtered.length} asignaturas</span>
          <span class="badge badge-green">${totalSeatsVisible} cupos abiertos</span>
          <a class="btn btn-secondary btn-sm" href="https://sia.unal.edu.co/Catalogo/facespublico/public/servicioPublico.jsf?taskflowId=task-flow-AC_CatalogoAsignaturas" target="_blank" rel="noopener noreferrer">
            Abrir Catálogo SIA ↗
          </a>
        </div>
      </div>

      <div class="catalog-filters">
        <input type="search" id="catSearch" value="${escapeHtml(catalogFilters.query || '')}" placeholder="Buscar por código, nombre o docente..." />
        <select id="catFacultad">
          <option value="ALL">Todas las Facultades (${faculties.length})</option>
          ${faculties
            .map(
              (f) => `<option value="${escapeHtml(f)}" ${catalogFilters.facultad === f ? 'selected' : ''}>${escapeHtml(f)}</option>`
            )
            .join('')}
        </select>
        <select id="catPlan">
          <option value="ALL">Todos los Planes (${filteredPlanes.length})</option>
          ${filteredPlanes
            .map(
              (p) =>
                `<option value="${escapeHtml(p.codigo)}" ${catalogFilters.plan === p.codigo ? 'selected' : ''}>${escapeHtml(p.codigo)} · ${escapeHtml(p.nombre)}</option>`
            )
            .join('')}
        </select>
        <select id="catTypology">
          <option value="ALL">Todas las tipologías</option>
          <option value="FUND. OBLIGATORIA" ${catalogFilters.typology === 'FUND. OBLIGATORIA' ? 'selected' : ''}>Fund. Obligatoria</option>
          <option value="FUND. OPTATIVA" ${catalogFilters.typology === 'FUND. OPTATIVA' ? 'selected' : ''}>Fund. Optativa</option>
          <option value="DISCIPLINAR OBLIGATORIA" ${catalogFilters.typology === 'DISCIPLINAR OBLIGATORIA' ? 'selected' : ''}>Disciplinar Obligatoria</option>
          <option value="DISCIPLINAR OPTATIVA" ${catalogFilters.typology === 'DISCIPLINAR OPTATIVA' ? 'selected' : ''}>Disciplinar Optativa</option>
          <option value="LIBRE ELECCIÓN" ${catalogFilters.typology === 'LIBRE ELECCIÓN' ? 'selected' : ''}>Libre Elección</option>
          <option value="NIVELACIÓN" ${catalogFilters.typology === 'NIVELACIÓN' ? 'selected' : ''}>Nivelación</option>
        </select>
        <label class="flex items-center gap-8 text-sm" style="cursor:pointer;white-space:nowrap">
          <input type="checkbox" id="catOnlySeats" ${catalogFilters.onlySeats ? 'checked' : ''} />
          <span>Con cupos</span>
        </label>
      </div>
    </div>

    <div class="grid mt-16" style="gap:14px">
      ${
        slice.length === 0
          ? `<div class="card empty-state">
              No hay asignaturas que coincidan con los filtros actuales.<br/>
              <span class="text-xs">Si necesitas una materia puntual en tiempo real, también puedes pegarla directo del SIA en la pestaña <strong>Armador Kairos</strong>.</span>
             </div>`
          : slice
              .map((c) => {
                const inKairos = loadedCodes.has(c.code);
                const openSeats = (c.groups || []).reduce((acc, g) => acc + (g.cupos > 0 ? g.cupos : 0), 0);
                const prereqText = (c.prerrequisitos || []).length
                  ? c.prerrequisitos.map((p) => (typeof p === 'string' ? p : `${p.code || ''} ${p.name || ''}`.trim())).join(', ')
                  : '';
                return `
                  <div class="course-card">
                    <div class="flex items-center justify-between wrap gap-12">
                      <div>
                        <div class="flex items-center gap-8 wrap">
                          <span class="badge badge-blue mono">${escapeHtml(c.code)}</span>
                          <strong style="font-size:15.5px">${escapeHtml(c.name)}</strong>
                          <span class="badge badge-muted">${c.credits} cr.</span>
                          ${c.tipologia ? `<span class="badge badge-purple">${escapeHtml(c.tipologia)}</span>` : ''}
                          ${seatBadge(openSeats)}
                        </div>
                        ${prereqText ? `<div class="text-xs text-muted" style="margin-top:4px">Prerrequisitos: ${escapeHtml(prereqText)}</div>` : ''}
                      </div>
                      <div class="flex gap-8">
                        <button class="btn ${inKairos ? 'btn-secondary' : 'btn-primary'} btn-sm add-kairos-btn" data-code="${escapeHtml(c.code)}">
                          ${inKairos ? '✓ En Kairos' : '+ Agregar a Kairos'}
                        </button>
                      </div>
                    </div>

                    ${
                      (c.groups || []).length > 0
                        ? `<div class="group-pill-list">
                            ${c.groups
                              .map(
                                (g) => `
                                <div class="group-card">
                                  <div class="flex items-center justify-between gap-8" style="margin-bottom:4px">
                                    <strong>Grupo ${escapeHtml(g.number)}</strong>
                                    ${seatBadge(g.cupos)}
                                  </div>
                                  <div class="text-xs text-muted" style="margin-bottom:4px">👨‍🏫 ${escapeHtml(g.teacher || 'Docente por asignar')}</div>
                                  <div class="text-xs mono">${formatSessions(g.sessions)}</div>
                                </div>
                              `
                              )
                              .join('')}
                           </div>`
                        : '<div class="text-xs text-muted" style="margin-top:8px">Sin grupos ofertados en este periodo.</div>'
                    }
                  </div>
                `;
              })
              .join('')
      }
    </div>

    ${
      totalPages > 1
        ? `<div class="flex items-center justify-between mt-16 card" style="padding:12px 16px">
            <button class="btn btn-secondary btn-sm" id="catPrevPage" ${safePage <= 1 ? 'disabled' : ''}>← Anterior</button>
            <span class="text-sm mono">Página ${safePage} de ${totalPages} (${filtered.length} resultados)</span>
            <button class="btn btn-secondary btn-sm" id="catNextPage" ${safePage >= totalPages ? 'disabled' : ''}>Siguiente →</button>
           </div>`
        : ''
    }
  `;

  // Wire filters
  const searchEl = container.querySelector('#catSearch');
  let debounceTimer;
  searchEl.addEventListener('input', () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      app.updateCatalogFilters({ query: searchEl.value, page: 1 });
    }, 180);
  });

  container.querySelector('#catFacultad').addEventListener('change', (e) => {
    app.updateCatalogFilters({ facultad: e.target.value, plan: 'ALL', page: 1 });
  });
  container.querySelector('#catPlan').addEventListener('change', (e) => {
    app.updateCatalogFilters({ plan: e.target.value, page: 1 });
  });
  container.querySelector('#catTypology').addEventListener('change', (e) => {
    app.updateCatalogFilters({ typology: e.target.value, page: 1 });
  });
  container.querySelector('#catOnlySeats').addEventListener('change', (e) => {
    app.updateCatalogFilters({ onlySeats: e.target.checked, page: 1 });
  });

  // Pagination
  const prevBtn = container.querySelector('#catPrevPage');
  const nextBtn = container.querySelector('#catNextPage');
  if (prevBtn) prevBtn.addEventListener('click', () => app.updateCatalogFilters({ page: safePage - 1 }));
  if (nextBtn) nextBtn.addEventListener('click', () => app.updateCatalogFilters({ page: safePage + 1 }));

  // Add to Kairos
  container.querySelectorAll('.add-kairos-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const course = courses.find((c) => c.code === btn.dataset.code);
      if (course) app.addSubjectToKairos(course);
    });
  });
}
