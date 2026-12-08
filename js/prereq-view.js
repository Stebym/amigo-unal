/**
 * Amigo UNAL - Malla Curricular y Grafo Interactivo de Prerrequisitos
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

/**
 * Computes topological levels (0 = no prereqs, 1 = depends on level 0, etc.)
 */
function computeLevels(planCourses) {
  const byCode = new Map(planCourses.map((c) => [c.code.toUpperCase(), c]));
  const memo = new Map();

  function levelOf(code, visiting = new Set()) {
    if (memo.has(code)) return memo.get(code);
    if (visiting.has(code)) return 0; // guard cycle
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

  // Default to student's SIA plan if available, else 3506 or first plan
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

  // Build reverse dependency map (unlocks)
  const unlocksMap = new Map();
  for (const c of planCourses) {
    for (const p of getPrereqCodes(c)) {
      if (!unlocksMap.has(p)) unlocksMap.set(p, []);
      unlocksMap.get(p).push(c);
    }
  }

  // Group courses by topological level (or semester hint if present)
  const columns = new Map();
  for (const c of planCourses) {
    const lvl = c.semestre_sugerido ? Number(c.semestre_sugerido) : (levelsMap.get(c.code.toUpperCase()) || 0) + 1;
    if (!columns.has(lvl)) columns.set(lvl, []);
    columns.get(lvl).push(c);
  }
  const sortedLevels = [...columns.keys()].sort((a, b) => a - b);

  // Determine status of each course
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
          <h2 class="card-title">🕸️ Malla Curricular y Prerrequisitos</h2>
          <p class="card-subtitle">
            ${
              siaHistory
                ? `Cruzado automáticamente con tu Historia Académica (${approvedSet.size} materias aprobadas).`
                : 'Carga tu Historia Académica en <strong>Estadísticas SIA</strong> para resaltar qué materias ya aprobaste y cuáles desbloqueaste.'
            }
          </p>
        </div>
        <div class="flex items-center gap-8 wrap">
          <select id="prereqPlanSelect" style="min-width:260px">
            ${allPlanes
              .map(
                (p) =>
                  `<option value="${escapeHtml(p.codigo)}" ${p.codigo === activePlanCode ? 'selected' : ''}>${escapeHtml(p.codigo)} · ${escapeHtml(p.nombre)}</option>`
              )
              .join('')}
          </select>
          <button class="btn btn-primary btn-sm" id="sendAvailableToKairosBtn" ${countAvailable === 0 ? 'disabled' : ''}>
            🚀 Mandar disponibles a Kairos
          </button>
        </div>
      </div>

      <div class="flex items-center gap-12 wrap text-xs">
        <span class="badge badge-green">✅ Aprobadas: ${countApproved}</span>
        <span class="badge badge-blue">🟢 Disponibles para ver: ${countAvailable}</span>
        <span class="badge badge-muted">🔒 Bloqueadas por prerrequisitos: ${countLocked}</span>
        <span class="text-muted">Haz clic en cualquier asignatura para ver qué exige, qué desbloquea y sus cupos en SIA.</span>
      </div>
    </div>

    ${
      selectedCourse
        ? (() => {
            const prereqs = getPrereqCodes(selectedCourse);
            const unlocks = unlocksMap.get(selectedCourse.code.toUpperCase()) || [];
            const openSeats = (selectedCourse.groups || []).reduce((s, g) => s + (g.cupos > 0 ? g.cupos : 0), 0);
            return `
              <div class="card mt-16" style="border-color:var(--amber)">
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
                              .map((p) => `${approvedSet.has(p) ? '✅' : '🔒'} ${p}`)
                              .join(', ')
                          : 'Ninguno (abierta)'
                      }
                      &nbsp;·&nbsp;
                      <strong>Desbloquea:</strong> ${
                        unlocks.length ? unlocks.map((u) => `${u.code} ${u.name}`).join(', ') : 'Ninguna en este plan'
                      }
                    </div>
                  </div>
                  <div class="flex gap-8">
                    <button class="btn btn-primary btn-sm" id="addSelectedPrereqToKairos">+ Agregar a Kairos</button>
                    <button class="btn btn-ghost btn-sm" id="clearSelectedPrereq">Cerrar detalle</button>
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
              Este plan (${escapeHtml(planObj?.nombre || activePlanCode)}) aún no tiene asignaturas sincronizadas en el catálogo local. Ejecuta el bot de GitHub Actions <code>Sync Catálogo SIA</code> para poblar todos los pregrados de Sede Medellín.
             </div>`
          : sortedLevels
              .map((lvl) => {
                const list = columns.get(lvl);
                return `
                  <div class="malla-col">
                    <div class="malla-col-title">
                      <span>Nivel ${lvl}</span>
                      <span>${list.length} mat.</span>
                    </div>
                    ${list
                      .map((c) => {
                        const st = statusOf(c);
                        const isHi = highlightedCodes.has(c.code.toUpperCase());
                        const openSeats = (c.groups || []).reduce((s, g) => s + (g.cupos > 0 ? g.cupos : 0), 0);
                        return `
                          <div class="malla-node ${st} ${isHi ? 'highlighted' : ''}" data-code="${escapeHtml(c.code)}">
                            <div class="flex items-center justify-between gap-8">
                              <span class="mono text-xs text-muted">${escapeHtml(c.code)}</span>
                              <span class="text-xs mono">${c.credits} cr.</span>
                            </div>
                            <div style="font-weight:700;margin:3px 0;line-height:1.25">${escapeHtml(c.name)}</div>
                            <div class="flex items-center justify-between text-xs text-muted">
                              <span>${st === 'approved' ? '✅ Aprobada' : st === 'available' ? '🟢 Disponible' : '🔒 Bloqueada'}</span>
                              <span>${openSeats > 0 ? `${openSeats} cupos` : ''}</span>
                            </div>
                          </div>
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
