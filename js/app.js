/**
 * Amigo UNAL - Controlador Principal y Estado Local
 */

import { MAX_SUBJECTS } from './kairos-engine.js';
import { renderStatsView } from './stats-view.js';
import { renderKairosView } from './kairos-view.js';
import { renderCatalogView } from './catalog-view.js';
import { renderPrereqView } from './prereq-view.js';

const STORAGE_KEYS = {
  theme: 'amigo_unal_theme',
  history: 'amigo_unal_sia_history_v1',
  kairos: 'amigo_unal_kairos_subjects_v1',
  kairosOpts: 'amigo_unal_kairos_opts_v1',
  favorites: 'amigo_unal_kairos_favs_v1',
  simRows: 'amigo_unal_sim_rows_v1',
};

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore quota errors
  }
}

class AmigoUnalApp {
  constructor() {
    this.state = {
      activeTab: 'stats',
      theme: localStorage.getItem(STORAGE_KEYS.theme) || 'light',
      metadata: null,
      planes: { planes: [] },
      catalog: { courses: [] },
      siaHistory: loadJson(STORAGE_KEYS.history, null),
      simulatorRows: loadJson(STORAGE_KEYS.simRows, [
        { code: '', name: 'Asignatura Proyectada 1', credits: 4, grade: 4.2 },
        { code: '', name: 'Asignatura Proyectada 2', credits: 3, grade: 4.5 },
        { code: '', name: 'Asignatura Proyectada 3', credits: 3, grade: 4.0 },
      ]),
      kairosSubjects: loadJson(STORAGE_KEYS.kairos, []),
      kairosOptions: loadJson(STORAGE_KEYS.kairosOpts, {
        onlyAvailableSeats: true,
        blockedCells: [],
        minCredits: 0,
        maxCredits: 24,
        minSubjects: 1,
        maxSubjects: 20,
        sortBy: 'gaps',
      }),
      kairosIndex: 0,
      kairosFavorites: loadJson(STORAGE_KEYS.favorites, []),
      expandedSubjectCodes: [],
      catalogFilters: {
        query: '',
        facultad: 'ALL',
        plan: 'ALL',
        typology: 'ALL',
        onlySeats: false,
        page: 1,
      },
      selectedPrereqPlan: null,
      selectedPrereqCode: null,
      targetGradGrade: 4.0,
    };

    this.initTheme();
    this.bindGlobalEvents();
    this.updateKairosBadge();
    this.renderActiveTab();
    this.loadCatalogData();
  }

  initTheme() {
    document.documentElement.setAttribute('data-theme', this.state.theme);
    const btn = document.getElementById('themeToggleBtn');
    if (btn) btn.textContent = this.state.theme === 'dark' ? 'Cuaderno claro' : 'Pizarrón oscuro';
  }

  bindGlobalEvents() {
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.addEventListener('click', () => this.switchTab(btn.dataset.tab));
    });

    document.getElementById('brandHome')?.addEventListener('click', () => this.switchTab('stats'));

    document.getElementById('themeToggleBtn')?.addEventListener('click', () => {
      this.state.theme = this.state.theme === 'dark' ? 'light' : 'dark';
      localStorage.setItem(STORAGE_KEYS.theme, this.state.theme);
      this.initTheme();
    });

    // Modal close
    document.getElementById('modalCloseBtn')?.addEventListener('click', () => this.closeModal());
    document.getElementById('modalBackdrop')?.addEventListener('click', (e) => {
      if (e.target.id === 'modalBackdrop') this.closeModal();
    });

    // Keyboard shortcuts in Kairos
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.closeModal();
      if (this.state.activeTab === 'kairos' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
        if (e.key === 'ArrowRight') document.getElementById('nextSchedBtn')?.click();
        if (e.key === 'ArrowLeft') document.getElementById('prevSchedBtn')?.click();
      }
    });
  }

  async loadCatalogData() {
    const statusText = document.getElementById('syncStatusText');
    try {
      const [metaRes, planesRes, catRes] = await Promise.all([
        fetch('data/metadata.json?v=' + Date.now()),
        fetch('data/planes_medellin.json?v=' + Date.now()),
        fetch('data/catalogo_medellin.json?v=' + Date.now()),
      ]);
      if (metaRes.ok) this.state.metadata = await metaRes.json();
      if (planesRes.ok) this.state.planes = await planesRes.json();
      if (catRes.ok) this.state.catalog = await catRes.json();

      const m = this.state.metadata || {};
      const nCourses = this.state.catalog?.courses?.length || 0;
      const nPlans = this.state.planes?.planes?.length || 0;
      statusText.innerHTML = `Catálogo Sede Medellín: <strong>${nPlans}</strong> pregrados, <strong>${nCourses}</strong> asignaturas sincronizadas (${m.periodo || 'SIA'}, corte ${m.updated_at || 'local'})`;
      this.renderActiveTab();
    } catch (err) {
      statusText.textContent = 'Catálogo local no disponible. Puedes usar Estadísticas SIA y pegar materias directo del SIA en Kairos.';
    }
  }

  switchTab(tab) {
    this.state.activeTab = tab;
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      const active = btn.dataset.tab === tab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('.tab-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === `tab-${tab}`);
    });
    this.renderActiveTab();
  }

  renderActiveTab() {
    const panel = document.getElementById(`tab-${this.state.activeTab}`);
    if (!panel) return;
    if (this.state.activeTab === 'stats') renderStatsView(panel, this);
    else if (this.state.activeTab === 'kairos') renderKairosView(panel, this);
    else if (this.state.activeTab === 'catalog') renderCatalogView(panel, this);
    else if (this.state.activeTab === 'prereqs') renderPrereqView(panel, this);
  }

  updateKairosBadge() {
    const badge = document.getElementById('kairosCountBadge');
    if (badge) badge.textContent = `${this.state.kairosSubjects.length}/${MAX_SUBJECTS}`;
  }

  // State mutations
  setSiaHistory(parsed) {
    this.state.siaHistory = parsed;
    saveJson(STORAGE_KEYS.history, parsed);
    this.renderActiveTab();
  }

  clearSiaHistory() {
    this.state.siaHistory = null;
    localStorage.removeItem(STORAGE_KEYS.history);
    this.renderActiveTab();
  }

  setSimulatorRows(rows, persist = true) {
    this.state.simulatorRows = rows;
    if (persist) saveJson(STORAGE_KEYS.simRows, rows);
  }

  setTargetGradGrade(val) {
    const n = Number(val);
    if (Number.isFinite(n) && n >= 3.0 && n <= 5.0) {
      this.state.targetGradGrade = n;
      this.renderActiveTab();
    }
  }

  addSubjectToKairos(course, mergeGroupsIfExists = false, silent = false) {
    const existingIdx = this.state.kairosSubjects.findIndex((s) => s.code === course.code);
    if (existingIdx >= 0) {
      if (mergeGroupsIfExists) {
        const ex = this.state.kairosSubjects[existingIdx];
        ex.groups = [...(ex.groups || []), ...(course.groups || [])];
        saveJson(STORAGE_KEYS.kairos, this.state.kairosSubjects);
        if (!silent) this.toast(`Grupo agregado a ${course.name}`);
        this.renderActiveTab();
        return;
      }
      if (!silent) this.toast(`${course.name} ya está en tu lista de Kairos`, 'warn');
      return;
    }

    if (this.state.kairosSubjects.length >= MAX_SUBJECTS) {
      if (!silent) this.toast(`Límite alcanzado: máximo ${MAX_SUBJECTS} materias en Kairos`, 'error');
      return;
    }

    const cloned = {
      code: course.code,
      name: course.name,
      credits: Number(course.credits || 3),
      required: this.state.kairosSubjects.length < 6, // First 6 default mandatory, 7-20 optional!
      enabled: true,
      groups: (course.groups || []).map((g, i) => ({
        id: g.id || `${course.code}-G${g.number || i + 1}`,
        number: String(g.number || i + 1),
        teacher: g.teacher || 'Por definir',
        cupos: g.cupos ?? null,
        sessions: g.sessions || [],
        disabled: false,
      })),
    };

    this.state.kairosSubjects.push(cloned);
    this.state.kairosIndex = 0;
    saveJson(STORAGE_KEYS.kairos, this.state.kairosSubjects);
    this.updateKairosBadge();
    if (!silent) this.toast(`+ ${cloned.name} agregada a Kairos (${this.state.kairosSubjects.length}/${MAX_SUBJECTS})`);
    this.renderActiveTab();
  }

  removeSubjectFromKairos(code) {
    this.state.kairosSubjects = this.state.kairosSubjects.filter((s) => s.code !== code);
    this.state.kairosIndex = 0;
    saveJson(STORAGE_KEYS.kairos, this.state.kairosSubjects);
    this.updateKairosBadge();
    this.renderActiveTab();
  }

  clearKairosSubjects() {
    this.state.kairosSubjects = [];
    this.state.kairosIndex = 0;
    saveJson(STORAGE_KEYS.kairos, []);
    this.updateKairosBadge();
    this.renderActiveTab();
  }

  importKairosSession(subjects, options) {
    this.state.kairosSubjects = (subjects || []).slice(0, MAX_SUBJECTS);
    if (options && typeof options === 'object') {
      this.state.kairosOptions = { ...this.state.kairosOptions, ...options };
      saveJson(STORAGE_KEYS.kairosOpts, this.state.kairosOptions);
    }
    this.state.kairosIndex = 0;
    saveJson(STORAGE_KEYS.kairos, this.state.kairosSubjects);
    this.updateKairosBadge();
    this.renderActiveTab();
  }

  toggleKairosSubject(code, enabled) {
    const s = this.state.kairosSubjects.find((x) => x.code === code);
    if (s) s.enabled = enabled;
    this.state.kairosIndex = 0;
    saveJson(STORAGE_KEYS.kairos, this.state.kairosSubjects);
    this.renderActiveTab();
  }

  toggleKairosSubjectRequired(code) {
    const s = this.state.kairosSubjects.find((x) => x.code === code);
    if (s) s.required = s.required === false ? true : false;
    this.state.kairosIndex = 0;
    saveJson(STORAGE_KEYS.kairos, this.state.kairosSubjects);
    this.renderActiveTab();
  }

  toggleExpandSubject(code) {
    const list = this.state.expandedSubjectCodes;
    const idx = list.indexOf(code);
    if (idx >= 0) list.splice(idx, 1);
    else list.push(code);
    this.renderActiveTab();
  }

  toggleKairosGroup(code, gid, enabled) {
    const s = this.state.kairosSubjects.find((x) => x.code === code);
    const g = s?.groups?.find((x) => x.id === gid);
    if (g) g.disabled = !enabled;
    this.state.kairosIndex = 0;
    saveJson(STORAGE_KEYS.kairos, this.state.kairosSubjects);
    this.renderActiveTab();
  }

  updateKairosOptions(patch) {
    this.state.kairosOptions = { ...this.state.kairosOptions, ...patch };
    this.state.kairosIndex = 0;
    saveJson(STORAGE_KEYS.kairosOpts, this.state.kairosOptions);
    this.renderActiveTab();
  }

  setKairosIndex(idx) {
    this.state.kairosIndex = idx;
    this.renderActiveTab();
  }

  toggleFavoriteSchedule(schedule) {
    const idx = this.state.kairosFavorites.findIndex((f) => f.id === schedule.id);
    if (idx >= 0) {
      this.state.kairosFavorites.splice(idx, 1);
      this.toast('Eliminado de favoritos');
    } else {
      this.state.kairosFavorites.push({ id: schedule.id, stats: schedule.stats });
      this.toast('Horario guardado en favoritos');
    }
    saveJson(STORAGE_KEYS.favorites, this.state.kairosFavorites);
    this.renderActiveTab();
  }

  removeFavoriteSchedule(id) {
    this.state.kairosFavorites = this.state.kairosFavorites.filter((f) => f.id !== id);
    saveJson(STORAGE_KEYS.favorites, this.state.kairosFavorites);
    this.renderActiveTab();
  }

  updateCatalogFilters(patch) {
    this.state.catalogFilters = { ...this.state.catalogFilters, ...patch };
    this.renderActiveTab();
  }

  setSelectedPrereqPlan(planCode) {
    this.state.selectedPrereqPlan = planCode;
    this.state.selectedPrereqCode = null;
    this.renderActiveTab();
  }

  setSelectedPrereqCode(code) {
    this.state.selectedPrereqCode = this.state.selectedPrereqCode === code ? null : code;
    this.renderActiveTab();
  }

  openModal(title, htmlContent) {
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalBody').innerHTML = htmlContent;
    document.getElementById('modalBackdrop').classList.remove('hidden');
  }

  closeModal() {
    document.getElementById('modalBackdrop').classList.add('hidden');
  }

  toast(message, type = 'success') {
    const container = document.getElementById('toastContainer');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => el.remove(), 3800);
  }

  getSampleSiaText() {
    return `Plan de estudios
3506 INGENIERÍA FÍSICA
Facultad: FACULTAD DE CIENCIAS
Hist. Acad.: 0000 ESTADO ABIERTO
Resumen
4.1 (Acumulado)
Pregrado - Promedio académico
2026-1S
3.9 (Acumulado)
Pregrado - P.A.P.A
2026-1S
Asignaturas
CÁLCULO DIFERENCIAL (1000004-M)\t4\tFUND. OBLIGATORIA\t2024-1S Ordinaria\t4.2
APROBADA
ÁLGEBRA LINEAL (1000003-M)\t4\tFUND. OBLIGATORIA\t2024-1S Ordinaria\t3.8
APROBADA
INTRODUCCIÓN A LA INGENIERÍA FÍSICA (3006851)\t1\tDISCIPLINAR OBLIGATORIA\t2024-1S Ordinaria\t4.8
APROBADA
CÁLCULO INTEGRAL (1000005-M)\t4\tFUND. OBLIGATORIA\t2024-2S Ordinaria\t3.9
APROBADA
FÍSICA MECÁNICA (1000019-M)\t4\tFUND. OBLIGATORIA\t2024-2S Ordinaria\t4.0
APROBADA
TALLER I (DIBUJO PARA INGENIERÍA) (3006872)\t5\tDISCIPLINAR OBLIGATORIA\t2024-2S Ordinaria\t4.4
APROBADA
ECUACIONES DIFERENCIALES (1000007-M)\t4\tFUND. OBLIGATORIA\t2025-1S Ordinaria\t2.4
REPROBADA
FÍSICA DE ELECTRICIDAD Y MAGNETISMO (1000017-M)\t4\tFUND. OBLIGATORIA\t2025-1S Ordinaria\t3.6
APROBADA
ECUACIONES DIFERENCIALES (1000007-M)\t4\tFUND. OBLIGATORIA\t2025-2S Ordinaria\t4.1
APROBADA
CÁLCULO EN VARIAS VARIABLES (1000006-M)\t4\tFUND. OBLIGATORIA\t2025-2S Ordinaria\t4.0
APROBADA
TALLER II (DISEÑO MECÁNICO) (3006873)\t5\tDISCIPLINAR OBLIGATORIA\t2025-2S Ordinaria\t4.3
APROBADA
FÍSICA DE OSCILACIONES, ONDAS Y ÓPTICA (1000020-M)\t4\tFUND. OBLIGATORIA\t2026-1S Ordinaria\t4.2
APROBADA
TALLER III (CIRCUITOS Y DISPOSITIVOS ELECTROMAGNÉTICOS) (3006874)\t5\tDISCIPLINAR OBLIGATORIA\t2026-1S Ordinaria\t4.5
APROBADA
Resumen de créditos
FUND. OBLIGATORIA\t63\t32\t31\t0\t36
FUND. OPTATIVA\t6\t0\t6\t0\t0
DISCIPLINAR OBLIGATORIA\t47\t16\t31\t0\t16
DISCIPLINAR OPTATIVA\t15\t0\t15\t0\t0
LIBRE ELECCIÓN\t36\t0\t36\t0\t0
TRABAJO DE GRADO\t6\t0\t6\t0\t0
TOTAL\t173\t48\t125\t0\t52
Porcentaje de Avance27,7%`;
  }
}

window.amigoUnal = new AmigoUnalApp();
