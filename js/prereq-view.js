/**
 * Amigo UNAL - Malla Curricular y Mapa de Prerrequisitos
 */

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getPrereqCodes(course) {
  return (course.prerrequisitos || [])
    .map((p) => (typeof p === 'string' ? p.match(/\b(\d{7}(?:-[A-Z])?)\b/)?.[1] || p : p.code))
    .filter(Boolean)
    .map((c) => c.toUpperCase());
}

function computeLevels(planCourses) {
  const byCode = new Map(planCourses.map((c) => [c.code.toUpperCase(), c]));
  const memo = new Map();

  function levelOf(code, visiting = new Set()) {
    if (memo.has(code)) return memo.get(code);
    if (visiting.has(code)) return 0;
    visiting.add(code);
    const c = byCode.get(code);
    if (!c) return 0;
    const prereqs = getPrereqCodes(c).filter((p) => byCode.has(p));
    let lvl = 0;
    for (const p of prereqs) {
      lvl = Math.max(lvl, levelOf(p, visiting) + 1);
    }
    visiting.delete(code);
    memo.set(code, lvl);
    return lvl;
  }

  for (const c of planCourses) {
    levelOf(c.code.toUpperCase());
  }
  return memo;
}

export function renderPrereqView(container, app) {
  const { siaHistory, catalog, planes, selectedPrereqPlan, selectedPrereqCode } = app.state;
  const allPlanes = planes?.planes || [];
  const allCourses = catalog?.courses || [];

  const activePlanCode =
    selectedPrereqPlan ||
    siaHistory?.meta?.planCode ||
    allPlanes.find((p) => p.codigo === '3506')?.codigo ||
    allPlanes[0]?.codigo ||
    '';

  const planObj = allPlanes.find((p) => p.codigo === activePlanCode);
  const planCourses = allCourses.filter((c) => (c.planes || []).includes(activePlanCode));

  const approvedSet = new Set((siaHistory?.metrics?.approvedCodes || []).map((c) => c.toUpperCase()));
  const levelsMap = computeLevels(planCourses);

  const unlocksMap = new Map();
  for (const c of planCourses) {
    for (const p of getPrereqCodes(c)) {
      if (!unlocksMap.has(p)) unlocksMap.set(p, []);
      unlocksMap.get(p).push(c);
    }
  }

  const columns = new Map();
  for (const c of planCourses) {
    const lvl = c.semestre_sugerido ? Number(c.semestre_sugerido) : (levelsMap.get(c.code.toUpperCase()) || 0) + 1;
    if (!columns.has(lvl)) columns.set(lvl, []);
    columns.get(lvl).push(c);
  }
  const sortedLevels = [...columns.keys()].sort((a, b) => a - b);

  const statusOf = (c) => {
    const code = c.code.toUpperCase();
    if (approvedSet.has(code)) return 'approved';
    const reqs = getPrereqCodes(c);
    const allMet = reqs.every((r) => approvedSet.has(r));
    return allMet ? 'available' : 'locked';
  };

  let countApproved = 0;
  let countAvailable = 0;
  let countLocked = 0;
  for (const c of planCourses) {
    const st = statusOf(c);
    if (st === 'approved') countApproved++;
    else if (st === 'available') countAvailable++;
    else countLocked++;
  }

  const selectedCourse = planCourses.find((c) => c.code === selectedPrereqCode) || null;
  const highlightedCodes = new Set();
  if (selectedCourse) {
    highlightedCodes.add(selectedCourse.code.toUpperCase());
    getPrereqCodes(selectedCourse).forEach((p) => highlightedCodes.add(p));
    (unlocksMap.get(selectedCourse.code.toUpperCase()) || []).forEach((u) => highlightedCodes.add(u.code.toUpperCase()));
  }

  container.innerHTML = `
    <div class="card">
      <div class="card-header">
        <div>
          <h1 class="page-title">Malla curricular y prerrequisitos</h1>
          <p class="card-subtitle">
            ${
              siaHistory
                ? `Cruzada automáticamente con tu historia académica (${approvedSet.size} asignaturas aprobadas).`
                : 'Carga tu Historia Académica en Estadísticas SIA para distinguir qué asignaturas ya aprobaste y cuáles están desbloqueadas.'
            }
          </p>
        </div>
        <div class="flex items-center gap-8 wrap">
          <select id="prereqPlanSelect" style="min-width:260px" aria-label="Seleccionar plan de estudios">
            ${allPlanes
              .map(
                (p) =>
                  `<option value="${escapeHtml(p.codigo)}" ${p.codigo === activePlanCode ? 'selected' : ''}>${escapeHtml(p.codigo)} ${escapeHtml(p.nombre)}</option>`
              )
              .join('')}
          </select>
          <button type="button" class="btn btn-primary btn-sm" id="sendAvailableToKairosBtn" ${countAvailable === 0 ? 'disabled' : ''}>
            Enviar disponibles a Kairos
          </button>
        </div>
      </div>

      <div class="meta-list">
        <span class="badge badge-green">Aprobadas: ${countApproved}</span>
        <span class="badge badge-blue">Disponibles: ${countAvailable}</span>
        <span class="badge badge-muted">Bloqueadas: ${countLocked}</span>
        <span>Selecciona una asignatura para revisar sus requisitos, lo que desbloquea y sus cupos en SIA.</span>
      </div>
    </div>

    ${
      selectedCourse
        ? (() => {
            const prereqs = getPrereqCodes(selectedCourse);
            const unlocks = unlocksMap.get(selectedCourse.code.toUpperCase()) || [];
            const openSeats = (selectedCourse.groups || []).reduce((s, g) => s + (g.cupos > 0 ? g.cupos : 0), 0);
            return `
              <div class="card mt-16" style="border-color:var(--ocre)">
                <div class="flex items-center justify-between wrap gap-12">
                  <div>
                    <div class="flex items-center gap-8 wrap">
                      <span class="badge badge-blue mono">${escapeHtml(selectedCourse.code)}</span>
                      <strong style="font-size:16px">${escapeHtml(selectedCourse.name)}</strong>
                      <span class="badge badge-muted">${selectedCourse.credits} créditos</span>
                      <span class="badge ${openSeats > 0 ? 'badge-green' : 'badge-red'}">${openSeats} cupos en SIA</span>
                    </div>
                    <div class="text-xs text-muted" style="margin-top:6px">
                      <strong>Prerrequisitos:</strong> ${
                        prereqs.length
                          ? prereqs
                              .map((p) => `${p} (${approvedSet.has(p) ? 'cumplido' : 'pendiente'})`)
                              .join(', ')
                          : 'Ninguno'
                      }.
                      <strong>Desbloquea:</strong> ${
                        unlocks.length ? unlocks.map((u) => `${u.code} ${u.name}`).join(', ') : 'Ninguna en este plan'
                      }.
                    </div>
                  </div>
                  <div class="flex gap-8">
                    <button type="button" class="btn btn-primary btn-sm" id="addSelectedPrereqToKairos">Agregar a Kairos</button>
                    <button type="button" class="btn btn-ghost btn-sm" id="clearSelectedPrereq">Cerrar</button>
                  </div>
                </div>
              </div>
            `;
          })()
        : ''
    }

    <div class="malla-columns mt-16">
      ${
        sortedLevels.length === 0
          ? `<div class="card empty-state" style="width:100%">
              El plan ${escapeHtml(planObj?.nombre || activePlanCode)} aún no tiene asignaturas sincronizadas localmente. Ejecuta <code>actualizar_catalogo.bat</code> para bajar este plan desde el SIA.
             </div>`
          : sortedLevels
              .map((lvl) => {
                const list = columns.get(lvl);
                return `
                  <div class="malla-col">
                    <div class="malla-col-title">
                      <span>Nivel ${lvl}</span>
                      <span class="mono">${list.length}</span>
                    </div>
                    ${list
                      .map((c) => {
                        const st = statusOf(c);
                        const isHi = highlightedCodes.has(c.code.toUpperCase());
                        const openSeats = (c.groups || []).reduce((s, g) => s + (g.cupos > 0 ? g.cupos : 0), 0);
                        const stateLabel = st === 'approved' ? 'Aprobada' : st === 'available' ? 'Disponible' : 'Bloqueada';
                        return `
                          <button type="button" class="malla-node ${st} ${isHi ? 'highlighted' : ''}" data-code="${escapeHtml(c.code)}">
                            <div class="flex items-center justify-between gap-8">
                              <span class="mono text-xs text-muted">${escapeHtml(c.code)}</span>
                              <span class="text-xs mono">${c.credits} cr.</span>
                            </div>
                            <div style="font-weight:600;margin:3px 0;line-height:1.25">${escapeHtml(c.name)}</div>
                            <div class="flex items-center justify-between text-xs text-muted">
                              <span>${stateLabel}</span>
                              <span>${openSeats > 0 ? `${openSeats} cupos` : ''}</span>
                            </div>
                          </button>
                        `;
                      })
                      .join('')}
                  </div>
                `;
              })
              .join('')
      }
    </div>
  `;

  container.querySelector('#prereqPlanSelect').addEventListener('change', (e) => {
    app.setSelectedPrereqPlan(e.target.value);
  });

  container.querySelectorAll('.malla-node').forEach((node) => {
    node.addEventListener('click', () => {
      app.setSelectedPrereqCode(node.dataset.code);
    });
  });

  const addSelBtn = container.querySelector('#addSelectedPrereqToKairos');
  if (addSelBtn && selectedCourse) {
    addSelBtn.addEventListener('click', () => app.addSubjectToKairos(selectedCourse));
  }
  const clearSelBtn = container.querySelector('#clearSelectedPrereq');
  if (clearSelBtn) {
    clearSelBtn.addEventListener('click', () => app.setSelectedPrereqCode(null));
  }

  container.querySelector('#sendAvailableToKairosBtn').addEventListener('click', () => {
    const avail = planCourses.filter((c) => statusOf(c) === 'available' && (c.groups || []).length > 0);
    let added = 0;
    for (const c of avail) {
      if (app.state.kairosSubjects.length >= 20) break;
      if (!app.state.kairosSubjects.some((k) => k.code === c.code)) {
        app.addSubjectToKairos(c, false, true);
        added++;
      }
    }
    app.toast(`Se enviaron ${added} materias disponibles al Armador Kairos`);
    app.switchTab('kairos');
  });
}
