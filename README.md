# Amigo UNAL 🟢

Portal académico abierto, rápido y 100% gratuito para estudiantes de la **Universidad Nacional de Colombia — Sede Medellín**, hospedado en **GitHub Pages** y actualizado automáticamente mediante **GitHub Actions** (sin backends pagos que se caigan).

🌐 **Sitio en vivo:** https://stebym.github.io/amigo-unal/

---

## ✨ Módulos incluidos

1. **📊 Estadísticas Académicas SIA (100% privadas en tu navegador)**
   - Pega tu Historia Académica del SIA (`Ctrl + A`, `Ctrl + C`) sin subir tus datos a ningún servidor.
   - Calcula **PA**, **P.A.P.A.** y **P.A.P.I.** semestre a semestre siguiendo el Acuerdo 008 de 2008.
   - Gráfica interactiva de evolución histórica, avance por tipología, distribución de notas, historial filtrable y **Calculadora / Simulador de PAPA, PA y PAPI**.

2. **🗓️ Armador de Horarios estilo Kairos (hasta 20 materias)**
   - Carga hasta **20 materias** desde el Catálogo SIA Sede Medellín, pegando grupos directo del SIA en época de inscripciones o ingresándolas manualmente.
   - Marca materias como **Obligatorias** u **Opcionales**, define rango de créditos/materias, filtra **solo grupos con cupos disponibles**, bloquea días o franjas horarias en la cuadrícula y genera combinaciones sin cruces en milisegundos.
   - Incluye funciones clásicas de Kairos: **🎲 elección aleatoria**, formato de bloques (`ASIG (LUG)` / `ASIG + DOCENTE` / `CÓDIGO + GR`), guardar/abrir sesiones `.json`, favoritos y exportación a **PNG**, **Excel (CSV)** y **Google Calendar (.ICS)**.

3. **📚 Catálogo y Cupos SIA — Sede Medellín Completa**
   - Buscador instantáneo de asignaturas, grupos, docentes, horarios, salones y **cupos disponibles** de las **11 facultades y 54 pregrados de Sede Medellín**.
   - Actualizado automáticamente por GitHub Actions desde `sia.unal.edu.co/Catalogo`.

4. **🕸️ Malla Curricular y Prerrequisitos**
   - Cruza automáticamente tu Historia Académica con los prerrequisitos del Catálogo SIA para mostrarte qué asignaturas ya aprobaste, cuáles tienes desbloqueadas y cuántas plazas tienen abiertas, con botón de 1 clic para enviarlas a Kairos.

---

## 🤖 Actualización del Catálogo SIA y Despliegue con GitHub Actions

- **Despliegue automático (`Publicar Amigo UNAL en GitHub Pages`)**: cada `git push` a `main` ejecuta las pruebas unitarias (`tests/test_sia_parser.mjs` y `tests/test_kairos_engine.mjs`) y publica automáticamente el sitio en https://stebym.github.io/amigo-unal/.
- **Actualización de horarios y cupos (`actualizar_catalogo.bat`)**: dado que el WAF CloudFront de `sia.unal.edu.co` bloquea (`HTTP 403`) IPs de datacenters extranjeros (como los runners `ubuntu-latest` de GitHub), puedes refrescar un plan, una facultad o **toda la Sede Medellín (54 pregrados)** con un solo clic ejecutando `actualizar_catalogo.bat` desde Colombia (usa tu Edge local sin descargar navegadores extra y hace `git push` automático para publicar en GitHub Pages).
- **Opción 100% automatizada en Actions**: el workflow `Sync Catalogo SIA Medellin` también está listo para correr por facultad en paralelo usando un runner `self-hosted` en Colombia.

---

## 🧪 Pruebas locales

```bash
node tests/test_sia_parser.mjs
node tests/test_kairos_engine.mjs
```

Para correr el bot localmente (requiere Python 3.11+ y Playwright):

```bash
pip install -r requirements.txt
playwright install chromium
python scripts/bot_catalogo_sia.py --plan 3506
```
