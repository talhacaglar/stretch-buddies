#!/usr/bin/env python3
"""Check every i18n/<code>.json against en.json, Art.js, Exercises.js and manifest.json.

Each catalog must carry exactly the English keys, keep the same %1/%2
placeholders in every plural form, and use only CLDR plural categories.

    python3 tools/check-i18n.py
"""
import json
import pathlib
import re
import sys

repo = pathlib.Path(__file__).resolve().parent.parent
i18n_dir = repo / "i18n"
english = json.loads((i18n_dir / "en.json").read_text(encoding="utf-8"))
manifest = json.loads((repo / "manifest.json").read_text(encoding="utf-8"))
art_src = (repo / "Art.js").read_text(encoding="utf-8")
ex_src = (repo / "Exercises.js").read_text(encoding="utf-8")

categories = {"zero", "one", "two", "few", "many", "other"}


def forms(value):
    return list(value.values()) if isinstance(value, dict) else [value]


def placeholders(text):
    return {p for p in ("%1", "%2") if p in text}


problems = []

# Cross-check Art.js character list against manifest.json and en.json.
ids_match = re.search(r"var\s+ids\s*=\s*(\[[^\]]+\])", art_src)
if not ids_match:
    problems.append("Art.js: could not parse `var ids`")
    art_ids = []
else:
    art_ids = json.loads(ids_match.group(1))

char_suffixes = [
    "tagline",
    "greeting.1", "greeting.2", "greeting.3",
    "eager.1", "eager.2",
    "cheer.1", "cheer.2", "cheer.3",
    "snoozed", "skipped",
]
plural_suffixes = {"greeting.1", "cheer.1", "snoozed"}

for cid in art_ids:
    for suffix in char_suffixes:
        key = f"{cid}.{suffix}"
        if key not in english:
            problems.append(f"en: missing character key {key}")
        elif suffix in plural_suffixes and not isinstance(english[key], dict):
            problems.append(f"en.{key}: expected plural object")

# Cross-check Exercises.js against en.json.
for m in re.finditer(r'\{\s*id:\s*"([^"]+)"[^}]*second:\s*(true|false)', ex_src):
    eid, has_second = m.group(1), m.group(2) == "true"
    for suffix in ("title", "text"):
        if f"exercise.{eid}.{suffix}" not in english:
            problems.append(f"en: missing exercise.{eid}.{suffix}")
    sec_key = f"exercise.{eid}.second"
    if has_second and sec_key not in english:
        problems.append(f"en: missing {sec_key}")
    if not has_second and sec_key in english:
        problems.append(f"en: unexpected {sec_key} for one-sided exercise")

# Cross-check manifest.json schema enums.
schema_by_key = {item["key"]: item for item in manifest.get("barWidget", {}).get("schema", [])}
expected_char_opts = ["random"] + art_ids
if schema_by_key.get("character", {}).get("options") != expected_char_opts:
    problems.append(
        f"manifest.json: character.options {schema_by_key.get('character', {}).get('options')} != {expected_char_opts}"
    )

catalog_codes = sorted(p.stem for p in i18n_dir.glob("*.json"))
manifest_langs = schema_by_key.get("language", {}).get("options", [])
if sorted(manifest_langs) != sorted(["auto"] + catalog_codes):
    problems.append(f"manifest.json: language.options {manifest_langs} out of sync with i18n/ ({catalog_codes})")

for path in sorted(i18n_dir.glob("*.json")):
    catalog = json.loads(path.read_text(encoding="utf-8"))
    code = path.stem
    for key in sorted(set(english) - set(catalog)):
        problems.append(f"{code}: missing {key}")
    for key in sorted(set(catalog) - set(english)):
        problems.append(f"{code}: unknown key {key}")
    for key, value in catalog.items():
        if key not in english:
            continue
        if isinstance(value, dict):
            if "other" not in value:
                problems.append(f"{code}.{key}: plural entry needs 'other'")
            for category in set(value) - categories:
                problems.append(f"{code}.{key}: unknown plural category '{category}'")
            if code == "ru":
                for req in ("one", "few", "many", "other"):
                    if req not in value:
                        problems.append(f"ru.{key}: missing '{req}' plural form")
        expected = placeholders(forms(english[key])[-1])
        for form in forms(value):
            if placeholders(form) != expected:
                problems.append(f"{code}.{key}: placeholders {sorted(placeholders(form))}, expected {sorted(expected)}")

if problems:
    print("\n".join(problems))
    sys.exit(1)
print(f"{len(catalog_codes)} catalogs, {len(english)} keys each ({len(art_ids)} buddies): OK")
