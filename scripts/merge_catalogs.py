#!/usr/bin/env python3
"""
Amigo UNAL - Fusiona múltiples fragmentos parciales de catálogo SIA (shards por facultad)
en el archivo único data/catalogo_medellin.json y regenera data/metadata.json.
"""

import glob
import json
import sys
from datetime import datetime, timezone, timedelta
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
SIA_URL = (
    "https://sia.unal.edu.co/Catalogo/facespublico/public/"
    "servicioPublico.jsf?taskflowId=task-flow-AC_CatalogoAsignaturas"
)


def bogota_now_str() -> str:
    tz = timezone(timedelta(hours=-5))
    return datetime.now(tz).strftime("%Y-%m-%d %H:%M COT")


def merge_shards(shard_pattern: str):
    shard_files = sorted(glob.glob(shard_pattern, recursive=True))
    if not shard_files:
        print(f"[WARN] No se encontraron shards con patrón: {shard_pattern}")
        return

    merged = {}

    # Seed with existing catalog first so partial failures never wipe valid courses
    existing_path = DATA_DIR / "catalogo_medellin.json"
    if existing_path.exists():
        try:
            existing = json.loads(existing_path.read_text(encoding="utf-8"))
            for c in existing.get("courses", []):
                merged[c["code"].upper()] = c
        except Exception as exc:
            print(f"[WARN] No se pudo leer catálogo previo: {exc}")

    for sf in shard_files:
        try:
            payload = json.loads(Path(sf).read_text(encoding="utf-8"))
        except Exception as exc:
            print(f"[WARN] Shard inválido {sf}: {exc}")
            continue

        for c in payload.get("courses", []):
            code = c["code"].upper()
            if code not in merged:
                merged[code] = c
            else:
                cur = merged[code]
                # Merge planes & facultades
                cur["planes"] = sorted(set(cur.get("planes", [])) | set(c.get("planes", [])))
                cur["facultades"] = sorted(set(cur.get("facultades", [])) | set(c.get("facultades", [])))
                # Prefer freshly scraped groups & prereqs when non-empty
                if c.get("groups"):
                    cur["groups"] = c["groups"]
                    cur["sin_programar"] = c.get("sin_programar", False)
                if c.get("prerrequisitos"):
                    cur["prerrequisitos"] = c["prerrequisitos"]
                if c.get("descripcion"):
                    cur["descripcion"] = c["descripcion"]
                merged[code] = cur

    courses_list = sorted(merged.values(), key=lambda x: (x.get("name", ""), x.get("code", "")))
    total_groups = sum(len(c.get("groups", [])) for c in courses_list)
    total_open_seats = sum(
        (g.get("cupos") or 0)
        for c in courses_list
        for g in c.get("groups", [])
        if (g.get("cupos") or 0) > 0
    )

    now = datetime.now(timezone(timedelta(hours=-5)))
    periodo = f"{now.year}-{'1S' if now.month <= 6 else '2S'}"
    updated_at = bogota_now_str()

    catalog_payload = {
        "sede": "1102 SEDE MEDELLÍN",
        "updated_at": updated_at,
        "total_courses": len(courses_list),
        "total_groups": total_groups,
        "courses": courses_list,
    }
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    existing_path.write_text(
        json.dumps(catalog_payload, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )

    meta_payload = {
        "app": "Amigo UNAL",
        "sede": "1102 SEDE MEDELLÍN",
        "periodo": periodo,
        "updated_at": updated_at,
        "source": SIA_URL,
        "total_courses": len(courses_list),
        "total_groups": total_groups,
        "total_open_seats": total_open_seats,
        "shards_merged": len(shard_files),
        "scope": "SEDE_MEDELLIN_COMPLETA",
    }
    (DATA_DIR / "metadata.json").write_text(
        json.dumps(meta_payload, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(json.dumps(meta_payload, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    pattern = sys.argv[1] if len(sys.argv) > 1 else "shards/**/catalogo_medellin.json"
    merge_shards(pattern)
