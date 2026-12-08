#!/usr/bin/env python3
"""
Amigo UNAL - Bot Scraper del Catálogo SIA (Sede Medellín · Todos los Pregrados)
Extrae asignaturas, créditos, tipologías, grupos, docentes, horarios, salones,
cupos disponibles y prerrequisitos desde el Catálogo Público del SIA UNAL
(Oracle ADF) usando Playwright.

Uso:
  python scripts/bot_catalogo_sia.py --all
  python scripts/bot_catalogo_sia.py --plan 3506
  python scripts/bot_catalogo_sia.py --facultad "3065 FACULTAD DE CIENCIAS"
"""

import argparse
import json
import os
import re
import sys
import time
from datetime import datetime, timezone, timedelta
from pathlib import Path

from playwright.sync_api import sync_playwright, TimeoutError as PwTimeout

SIA_URL = (
    "https://sia.unal.edu.co/Catalogo/facespublico/public/"
    "servicioPublico.jsf?taskflowId=task-flow-AC_CatalogoAsignaturas"
)
SEDE_MEDELLIN_LABEL = "1102 SEDE MEDELLÍN"
NIVEL_PREGRADO_LABEL = "Pregrado"

DAY_MAP = {
    "LUNES": 0,
    "MARTES": 1,
    "MIERCOLES": 2,
    "MIÉRCOLES": 2,
    "JUEVES": 3,
    "VIERNES": 4,
    "SABADO": 5,
    "SÁBADO": 5,
    "DOMINGO": 6,
}

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"


def bogota_now_str() -> str:
    tz = timezone(timedelta(hours=-5))
    return datetime.now(tz).strftime("%Y-%m-%d %H:%M COT")


def wait_adf_sync(page, timeout_ms: int = 30000):
    """Espera a que Oracle ADF termine la sincronización PPR con el servidor."""
    page.wait_for_function(
        "() => window.AdfPage && window.AdfPage.PAGE && "
        "window.AdfPage.PAGE.isSynchronizedWithServer() === true",
        timeout=timeout_ms,
    )
    page.wait_for_timeout(250)


def adf_select_by_label(page, selector: str, label_substring: str, timeout_ms: int = 30000) -> str:
    """
    Selecciona una opción en un <select> Oracle ADF respetando el quirk de `_afov`:
    hace focus() antes de seleccionar para asegurar que dispare el valueChange PPR.
    """
    sel = page.locator(selector).first
    sel.wait_for(state="visible", timeout=timeout_ms)
    page.wait_for_function(
        "(s) => { const el = document.querySelector(s); return el && !el.disabled; }",
        arg=selector,
        timeout=timeout_ms,
    )

    options = sel.evaluate(
        """(el) => Array.from(el.options).map(o => ({
            value: o.value,
            text: (o.textContent || '').trim()
        }))"""
    )

    target = None
    needle = label_substring.strip().upper()
    for opt in options:
        if opt["text"].upper() == needle:
            target = opt
            break
    if not target:
        for opt in options:
            if needle in opt["text"].upper():
                target = opt
                break

    if not target:
        raise RuntimeError(f"No se encontró opción '{label_substring}' en {selector}. Opciones: {options[:10]}")

    sel.focus()
    page.wait_for_timeout(120)
    sel.select_option(value=target["value"])
    wait_adf_sync(page, timeout_ms=timeout_ms)
    return target["text"]


def adf_select_by_value(page, selector: str, value: str, timeout_ms: int = 30000):
    sel = page.locator(selector).first
    sel.wait_for(state="visible", timeout=timeout_ms)
    page.wait_for_function(
        "(s) => { const el = document.querySelector(s); return el && !el.disabled; }",
        arg=selector,
        timeout=timeout_ms,
    )
    sel.focus()
    page.wait_for_timeout(120)
    sel.select_option(value=value)
    wait_adf_sync(page, timeout_ms=timeout_ms)


def get_select_options(page, selector: str):
    sel = page.locator(selector).first
    sel.wait_for(state="visible", timeout=20000)
    return sel.evaluate(
        """(el) => Array.from(el.options)
            .map(o => ({ value: o.value, text: (o.textContent || '').trim() }))
            .filter(o => o.text && o.value !== '' && !o.text.startsWith('---'))"""
    )


def normalize_tipologia(raw: str) -> str:
    s = re.sub(r"\s*\([A-Z]\)\s*$", "", (raw or "").strip()).upper()
    if s == "LIBRE ELECCION":
        return "LIBRE ELECCIÓN"
    if s == "NIVELACION":
        return "NIVELACIÓN"
    return s


def parse_schedule_line(line: str, room_str: str):
    m = re.search(
        r"(LUNES|MARTES|MI[EÉ]RCOLES|JUEVES|VIERNES|S[AÁ]BADO|DOMINGO)\s+de\s+(\d{1,2}:\d{2})\s+a\s+(\d{1,2}:\d{2})",
        line or "",
        re.IGNORECASE,
    )
    if not m:
        return None
    day_key = m.group(1).upper()
    day_idx = DAY_MAP.get(day_key, -1)
    if day_idx < 0:
        return None
    return {
        "day": day_idx,
        "start": m.group(2),
        "end": m.group(3),
        "room": room_str.strip(" ."),
    }


def extract_course_detail(page) -> dict:
    """Extrae grupos, horarios, salones, docentes, cupos y prerrequisitos de la vista detalle."""
    raw = page.evaluate(
        """() => {
            const clean = (s) => (s || '').replace(/\\s+/g, ' ').trim();
            const qText = (root, sel) => clean(root.querySelector(sel)?.textContent || '');

            const title = qText(document, 'span[id$=":t2:w-titulo"]');
            const tipologia = qText(document, 'span[id$=":ot2"]');
            const creditos = qText(document, 'span[id$=":ot1"]');

            // Grupos (div[id*=":i2:"][id*=":i3:"][id$=":sdh2"])
            const groupCards = Array.from(document.querySelectorAll('div[id*=":i2:"][id*=":i3:"][id$=":sdh2"]'));
            const groups = groupCards.map((card, idx) => {
                const header = qText(card, 'td[id$=":sdh2::_afrTtxt"]');
                const teachers = Array.from(card.querySelectorAll('span[id*=":i4:"][id$=":ot8"]'))
                    .map(el => clean(el.textContent).replace(/\\.$/, ''))
                    .filter(Boolean);
                const cuposStr = qText(card, 'span[id$=":ot24"]');
                const jornada = qText(card, 'span[id$=":ot26"]');
                const duracion = qText(card, 'span[id$=":ot15"]');

                // Horarios y salones
                const slotNodes = Array.from(card.querySelectorAll('span[id*=":i111:"][id$=":pgl10"]'));
                const rawSessions = slotNodes.map(sn => {
                    const dt = qText(sn, 'span[id$=":ot10"]');
                    const roomCode = qText(sn, 'span[id$=":ot28"]').replace(/\\.$/, '');
                    const building = qText(sn, 'span[id$=":ot29"]').replace(/\\.$/, '');
                    const roomName = qText(sn, 'span[id$=":ot27"]').replace(/\\.$/, '');
                    const roomLabel = [building, roomCode].filter(Boolean).join(' · ') || roomName;
                    return { dt, room: roomLabel };
                });

                // Fecha de inicio/fin (para deducir periodo si es útil)
                const fechaInicio = qText(card, 'span[id$=":ot12"]');

                return {
                    header,
                    teachers,
                    cuposStr,
                    jornada,
                    duracion,
                    fechaInicio,
                    rawSessions,
                };
            });

            // Prerrequisitos (span[id*=":i7:"][id$=":pgl20"])
            const condNodes = Array.from(document.querySelectorAll('span[id*=":i7:"][id$=":pgl20"]'));
            const prereqGroups = condNodes.map(cn => {
                const tipo = qText(cn, 'span[id$=":ot34"]'); // M, O, E, A
                const todas = qText(cn, 'span[id$=":ot36"]'); // [S] o [N]
                const cursos = Array.from(cn.querySelectorAll('span[id*=":i8:"][id$=":pgl23"]')).map(c => ({
                    code: qText(c, 'span[id$=":ot39"]').toUpperCase(),
                    name: qText(c, 'span[id$=":ot40"]'),
                })).filter(c => c.code);
                return { tipo, todas, cursos };
            }).filter(g => g.cursos.length > 0);

            return { title, tipologia, creditos, groups, prereqGroups };
        }"""
    )

    groups_out = []
    seen_group_nums = set()
    for i, g in enumerate(raw.get("groups", [])):
        m_num = re.search(r"Grupo\s+(\d+[A-Za-z]?)", g.get("header", ""), re.IGNORECASE)
        if not m_num:
            m_num = re.search(r"\((\d+)\)", g.get("header", ""))
        num = m_num.group(1) if m_num else str(i + 1)

        # Deduplicate repeated activity blocks if needed
        key_num = f"{num}-{i}" if num in seen_group_nums else num
        seen_group_nums.add(num)

        sessions = []
        seen_ses = set()
        for rs in g.get("rawSessions", []):
            parsed_ses = parse_schedule_line(rs.get("dt", ""), rs.get("room", ""))
            if parsed_ses:
                sk = (parsed_ses["day"], parsed_ses["start"], parsed_ses["end"], parsed_ses["room"])
                if sk not in seen_ses:
                    seen_ses.add(sk)
                    sessions.append(parsed_ses)

        cupos_val = None
        if g.get("cuposStr", "").isdigit():
            cupos_val = int(g["cuposStr"])

        groups_out.append(
            {
                "id": f"G{key_num}",
                "number": num,
                "teacher": ", ".join(g.get("teachers", [])) or "Por asignar",
                "cupos": cupos_val,
                "jornada": g.get("jornada", ""),
                "sessions": sessions,
            }
        )

    # Flatten mandatory/corequisite codes for easy graph usage + keep structured conditions
    prereq_flat = []
    seen_pr = set()
    for cond in raw.get("prereqGroups", []):
        if cond.get("tipo") == "A":  # Incompatibilidad, no prerrequisito
            continue
        for c in cond.get("cursos", []):
            if c["code"] not in seen_pr:
                seen_pr.add(c["code"])
                prereq_flat.append({"code": c["code"], "name": c["name"], "tipo": cond.get("tipo", "M")})

    return {
        "groups": groups_out,
        "prerrequisitos": prereq_flat,
        "prereq_condiciones": raw.get("prereqGroups", []),
    }


def init_sede_medellin(page):
    """Carga el Catálogo SIA y selecciona Pregrado -> 1102 SEDE MEDELLÍN."""
    # Limpiar cookies evita errorNavegacion.jsf de Oracle ADF al reabrir sesión
    page.context.clear_cookies()
    resp = page.goto(SIA_URL, wait_until="load", timeout=60000)
    status = resp.status if resp else 0
    print(f"[INFO] HTTP status inicial: {status} | URL: {page.url}")
    if status == 403:
        raise RuntimeError(
            "El WAF CloudFront de sia.unal.edu.co devolvió HTTP 403 (IP de datacenter/extranjero bloqueada). "
            "Ejecuta actualizar_catalogo.bat desde tu PC en Colombia (o en un runner self-hosted en Colombia) "
            "para sincronizar data/catalogo_medellin.json y publicar automáticamente en GitHub Pages."
        )
    # Oracle ADF ejecuta un loopback redirect en JS que recarga la página con _afrLoop
    try:
        page.wait_for_load_state("networkidle", timeout=25000)
    except Exception:
        pass
    try:
        page.wait_for_selector('select[id$=":soc1::content"]', timeout=45000)
    except Exception as exc:
        print(f"[DEBUG] URL actual: {page.url}")
        print(f"[DEBUG] Título: {page.title()}")
        snippet = page.evaluate("() => (document.body ? document.body.innerText : '').slice(0, 600)")
        print(f"[DEBUG] Body snippet: {snippet!r}")
        raise exc
    wait_adf_sync(page)

    # Seleccionar Pregrado (value="0"); manejar quirk inicial si soc9 sigue deshabilitado
    adf_select_by_label(page, 'select[id$=":soc1::content"]', NIVEL_PREGRADO_LABEL)
    sede_disabled = page.eval_on_selector('select[id$=":soc9::content"]', "el => el.disabled")
    if sede_disabled:
        adf_select_by_value(page, 'select[id$=":soc1::content"]', "1")
        adf_select_by_value(page, 'select[id$=":soc1::content"]', "0")

    adf_select_by_label(page, 'select[id$=":soc9::content"]', SEDE_MEDELLIN_LABEL)


def scrape_sede_medellin(
    plan_filter=None,
    facultad_filter=None,
    skip_unscheduled=True,
    max_courses_per_plan=None,
    merge_existing=True,
    headless=True,
    channel=None,
):
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    catalog_path = DATA_DIR / "catalogo_medellin.json"
    planes_path = DATA_DIR / "planes_medellin.json"
    meta_path = DATA_DIR / "metadata.json"

    # Load existing courses when doing targeted update so we don't wipe other plans
    courses_by_code = {}
    if merge_existing and catalog_path.exists():
        try:
            existing = json.loads(catalog_path.read_text(encoding="utf-8"))
            for c in existing.get("courses", []):
                courses_by_code[c["code"].upper()] = c
            print(f"[INFO] Cargadas {len(courses_by_code)} asignaturas previas para fusionar.")
        except Exception as exc:
            print(f"[WARN] No se pudo leer catálogo previo: {exc}")

    # Track which course codes have already had their detail view scraped in THIS run
    scraped_detail_this_run = set()
    discovered_planes = []

    with sync_playwright() as p:
        launch_kwargs = {"headless": headless}
        if channel:
            launch_kwargs["channel"] = channel
        browser = p.chromium.launch(**launch_kwargs)
        context = browser.new_context(
            viewport={"width": 1366, "height": 900},
            locale="es-CO",
            user_agent=(
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) "
                "Chrome/131.0.0.0 Safari/537.36"
            ),
        )
        page = context.new_page()

        print("[INFO] Abriendo Catálogo SIA UNAL (Pregrado -> 1102 SEDE MEDELLÍN)...")
        init_sede_medellin(page)

        facultades = get_select_options(page, 'select[id$=":soc2::content"]')
        print(f"[INFO] Facultades encontradas en Sede Medellín: {len(facultades)}")

        for fac in facultades:
            fac_text = fac["text"]
            if facultad_filter and facultad_filter.upper() not in fac_text.upper():
                continue

            print(f"\n=== Facultad: {fac_text} ===")
            try:
                adf_select_by_value(page, 'select[id$=":soc2::content"]', fac["value"])
                planes = get_select_options(page, 'select[id$=":soc3::content"]')
            except Exception as exc:
                print(f"[ERR] Falló al cargar facultad {fac_text}: {exc}")
                init_sede_medellin(page)
                continue

            for plan in planes:
                plan_text = plan["text"]
                m_plan = re.match(r"^([A-Za-z0-9]+)\s+(.+)$", plan_text)
                plan_code = m_plan.group(1) if m_plan else plan["value"]
                plan_name = m_plan.group(2).strip() if m_plan else plan_text

                discovered_planes.append(
                    {
                        "facultad": fac_text,
                        "facultad_idx": fac["value"],
                        "codigo": plan_code,
                        "nombre": plan_name,
                        "plan_idx": plan["value"],
                    }
                )

                if plan_filter and plan_code.upper() != plan_filter.upper():
                    continue

                print(f"  -> Plan {plan_code} · {plan_name}")
                try:
                    adf_select_by_value(page, 'select[id$=":soc3::content"]', plan["value"])
                    # Click Mostrar
                    mostrar = page.locator('div[id$=":cb1"] a.af_button_link').first
                    mostrar.wait_for(state="visible", timeout=20000)
                    mostrar.click()
                    wait_adf_sync(page, timeout_ms=45000)

                    # Read rows from results table
                    rows = page.evaluate(
                        """() => {
                            const clean = (s) => (s || '').replace(/\\s+/g, ' ').trim();
                            const trs = Array.from(document.querySelectorAll('div[id$=":t4::db"] tr.af_table_data-row'));
                            return trs.map((tr, idx) => {
                                const tds = tr.querySelectorAll('td');
                                const link = tr.querySelector('a[id$=":cl2"]');
                                const code = clean(link?.textContent || tds[0]?.textContent || '').toUpperCase();
                                const linkId = link?.id || '';
                                const col2 = tds[1];
                                const name = clean(col2?.querySelector('span > span')?.textContent || col2?.textContent || '');
                                const sinProgramar = (col2?.textContent || '').toUpperCase().includes('ASIGNATURA SIN PROGRAMAR');
                                const credits = parseInt(clean(tds[2]?.textContent || '0'), 10) || 0;
                                const tipologia = clean(tds[3]?.textContent || '');
                                const descripcion = clean(tds[4]?.textContent || '').slice(0, 320);
                                return { idx, code, linkId, name, sinProgramar, credits, tipologia, descripcion };
                            }).filter(r => r.code);
                        }"""
                    )

                    print(f"     {len(rows)} asignaturas listadas en tabla.")
                    limit = max_courses_per_plan or len(rows)

                    for row in rows[:limit]:
                        code = row["code"]
                        entry = courses_by_code.get(
                            code,
                            {
                                "code": code,
                                "name": row["name"],
                                "credits": row["credits"],
                                "tipologia": normalize_tipologia(row["tipologia"]),
                                "descripcion": row["descripcion"],
                                "sin_programar": row["sinProgramar"],
                                "facultades": [],
                                "planes": [],
                                "groups": [],
                                "prerrequisitos": [],
                            },
                        )

                        # Update metadata & memberships
                        entry["name"] = row["name"] or entry["name"]
                        entry["credits"] = row["credits"] or entry["credits"]
                        entry["tipologia"] = normalize_tipologia(row["tipologia"]) or entry["tipologia"]
                        entry["sin_programar"] = row["sinProgramar"]
                        if fac_text not in entry["facultades"]:
                            entry["facultades"].append(fac_text)
                        if plan_code not in entry["planes"]:
                            entry["planes"].append(plan_code)
                        courses_by_code[code] = entry

                        # Decide whether to open detail page
                        if code in scraped_detail_this_run:
                            continue
                        if skip_unscheduled and row["sinProgramar"]:
                            entry["groups"] = []
                            scraped_detail_this_run.add(code)
                            continue

                        # Click course link to inspect groups, cupos, schedules & prereqs
                        try:
                            link_sel = f'a[id="{row["linkId"]}"]'
                            link_el = page.locator(link_sel).first
                            link_el.scroll_into_view_if_needed(timeout=8000)
                            link_el.click()
                            page.wait_for_selector('span[id$=":t2:w-titulo"]', timeout=25000)
                            wait_adf_sync(page, timeout_ms=30000)

                            detail = extract_course_detail(page)
                            entry["groups"] = [
                                {**g, "id": f"{code}-{g['id']}"} for g in detail["groups"]
                            ]
                            entry["prerrequisitos"] = detail["prerrequisitos"]
                            scraped_detail_this_run.add(code)
                            open_seats = sum((g.get("cupos") or 0) for g in entry["groups"] if (g.get("cupos") or 0) > 0)
                            print(
                                f"     [{row['idx'] + 1}/{len(rows)}] {code} {entry['name'][:40]} -> "
                                f"{len(entry['groups'])} grupos, {open_seats} cupos, {len(entry['prerrequisitos'])} prereqs"
                            )

                            # Click Volver (returns to pt1:r1:0: with table intact!)
                            volver = page.locator('a.af_button_link:has-text("Volver")').first
                            volver.wait_for(state="visible", timeout=15000)
                            volver.click()
                            page.wait_for_selector('div[id$=":t4::db"]', timeout=25000)
                            wait_adf_sync(page, timeout_ms=30000)
                        except Exception as inner_exc:
                            print(f"     [WARN] Error en detalle de {code}: {inner_exc}")
                            # Recover cleanly back to plan results
                            init_sede_medellin(page)
                            adf_select_by_value(page, 'select[id$=":soc2::content"]', fac["value"])
                            adf_select_by_value(page, 'select[id$=":soc3::content"]', plan["value"])
                            page.locator('div[id$=":cb1"] a.af_button_link').first.click()
                            wait_adf_sync(page, timeout_ms=40000)

                except Exception as plan_exc:
                    print(f"  [ERR] Error en plan {plan_code}: {plan_exc}")
                    try:
                        init_sede_medellin(page)
                        adf_select_by_value(page, 'select[id$=":soc2::content"]', fac["value"])
                    except Exception:
                        init_sede_medellin(page)

        browser.close()

    # Sort courses cleanly and save outputs
    courses_list = sorted(courses_by_code.values(), key=lambda c: (c["name"], c["code"]))
    total_groups = sum(len(c.get("groups", [])) for c in courses_list)
    total_open_seats = sum(
        g.get("cupos", 0) or 0
        for c in courses_list
        for g in c.get("groups", [])
        if (g.get("cupos") or 0) > 0
    )

    catalog_payload = {
        "sede": SEDE_MEDELLIN_LABEL,
        "updated_at": bogota_now_str(),
        "total_courses": len(courses_list),
        "total_groups": total_groups,
        "courses": courses_list,
    }
    catalog_path.write_text(json.dumps(catalog_payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    # Update planes_medellin.json only if full discovery happened
    if discovered_planes and not facultad_filter and not plan_filter:
        planes_payload = {
            "sede": SEDE_MEDELLIN_LABEL,
            "nivel": NIVEL_PREGRADO_LABEL,
            "total_facultades": len({p["facultad"] for p in discovered_planes}),
            "total_planes": len(discovered_planes),
            "planes": discovered_planes,
        }
        planes_path.write_text(json.dumps(planes_payload, ensure_ascii=False, indent=2), encoding="utf-8")

    # Infer current UNAL academic period from date
    now = datetime.now(timezone(timedelta(hours=-5)))
    periodo = f"{now.year}-{'1S' if now.month <= 6 else '2S'}"

    meta_payload = {
        "app": "Amigo UNAL",
        "sede": SEDE_MEDELLIN_LABEL,
        "periodo": periodo,
        "updated_at": bogota_now_str(),
        "source": SIA_URL,
        "total_courses": len(courses_list),
        "total_groups": total_groups,
        "total_open_seats": total_open_seats,
        "scraped_this_run": len(scraped_detail_this_run),
        "scope": plan_filter or facultad_filter or "SEDE_MEDELLIN_COMPLETA",
    }
    meta_path.write_text(json.dumps(meta_payload, ensure_ascii=False, indent=2), encoding="utf-8")

    print("\n=== SINCRONIZACIÓN FINALIZADA ===")
    print(json.dumps(meta_payload, ensure_ascii=False, indent=2))


def main():
    parser = argparse.ArgumentParser(description="Scraper del Catálogo SIA UNAL - Sede Medellín")
    parser.add_argument("--all", action="store_true", help="Sincronizar todos los pregrados de Sede Medellín")
    parser.add_argument("--plan", type=str, default=None, help="Código de plan específico (ej: 3506)")
    parser.add_argument("--facultad", type=str, default=None, help="Filtrar por nombre o código de facultad (ej: 3065)")
    parser.add_argument("--include-unscheduled", action="store_true", help="Entrar también a asignaturas sin programar")
    parser.add_argument("--max-courses", type=int, default=None, help="Máximo de asignaturas por plan (para pruebas)")
    parser.add_argument("--no-merge", action="store_true", help="Reemplazar catálogo previo en vez de fusionar")
    parser.add_argument("--headed", action="store_true", help="Ejecutar navegador visible")
    parser.add_argument("--channel", type=str, default=None, help="Navegador local opcional: msedge o chrome")
    args = parser.parse_args()

    scrape_sede_medellin(
        plan_filter=args.plan,
        facultad_filter=args.facultad,
        skip_unscheduled=not args.include_unscheduled,
        max_courses_per_plan=args.max_courses,
        merge_existing=not args.no_merge,
        headless=not args.headed,
        channel=args.channel,
    )


if __name__ == "__main__":
    main()
