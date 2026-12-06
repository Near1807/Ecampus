#!/usr/bin/env python3
"""Revue IA d'une pull request avec l'API Gemini.

Usage : review.py <fichier_diff> <fichier_sortie>

Lit le diff de la PR, l'envoie à Gemini avec les consignes de prompt.md, et
écrit la réponse (Markdown) dans <fichier_sortie>. Si ce fichier n'est pas
écrit, le workflow ne publie aucun commentaire.

Variables d'environnement :
  GEMINI_API_KEY   clé API (secret du dépôt). Absente : pas de revue, sans erreur.
  GEMINI_MODEL     modèle Gemini à utiliser (variable du dépôt).
  PR_TITLE, PR_BODY, HEAD_SHA   fournies par le workflow.

Les cas « normaux » (pas de clé, diff vide, quota gratuit dépassé) affichent un
avertissement et sortent avec le code 0 : la revue IA ne doit jamais gêner une PR.

Bibliothèque standard uniquement : aucun « pip install » nécessaire.
"""

import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

API_ROOT = "https://generativelanguage.googleapis.com/v1beta"
PROMPT_FILE = Path(__file__).with_name("prompt.md")

# Au-delà, le diff est coupé pour rester dans le quota de jetons gratuit.
MAX_DIFF_CHARS = 150_000
# Un commentaire GitHub est limité à 65 536 caractères.
MAX_REVIEW_CHARS = 60_000
TIMEOUT_SECONDS = 120


def warning(message: str) -> None:
    """Avertissement visible dans le résumé du job GitHub Actions."""
    print(f"::warning title=Revue IA::{message}")


def error(message: str) -> None:
    print(f"::error title=Revue IA::{message}")


def build_request_body(system_prompt: str, pr_title: str, pr_body: str,
                       diff: str, truncated: bool) -> dict:
    note = ""
    if truncated:
        note = ("\n\nLe diff ci-dessus a été tronqué car il est trop long. "
                "Signale-le au début de ta réponse et ne commente que la partie fournie.")
    user_text = (
        f"Titre de la PR : {pr_title or '(sans titre)'}\n\n"
        f"Description de la PR :\n{pr_body or '(aucune description)'}\n\n"
        f"<diff>\n{diff}\n</diff>{note}"
    )
    return {
        "systemInstruction": {"parts": [{"text": system_prompt}]},
        "contents": [{"role": "user", "parts": [{"text": user_text}]}],
        "generationConfig": {"temperature": 0.2},
    }


def call_gemini(api_key: str, model: str, body: dict) -> dict:
    url = f"{API_ROOT}/models/{urllib.parse.quote(model, safe='-._')}:generateContent"
    request = urllib.request.Request(
        url,
        data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json", "x-goog-api-key": api_key},
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
        return json.load(response)


def list_models(api_key: str) -> list[str]:
    """Modèles accessibles avec cette clé qui savent générer du texte."""
    request = urllib.request.Request(
        f"{API_ROOT}/models?pageSize=1000",
        headers={"x-goog-api-key": api_key},
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            data = json.load(response)
    except (urllib.error.URLError, TimeoutError, ValueError):
        return []
    return [
        model["name"].removeprefix("models/")
        for model in data.get("models", [])
        if "generateContent" in model.get("supportedGenerationMethods", [])
    ]


def extract_text(data: dict) -> tuple[str | None, str | None]:
    """Renvoie (texte, None) si Gemini a répondu, sinon (None, raison)."""
    candidates = data.get("candidates") or []
    if not candidates:
        reason = data.get("promptFeedback", {}).get("blockReason", "inconnue")
        return None, f"aucune réponse (raison : {reason})"
    parts = candidates[0].get("content", {}).get("parts", [])
    text = "".join(part.get("text", "") for part in parts if not part.get("thought")).strip()
    if not text:
        reason = candidates[0].get("finishReason", "inconnue")
        return None, f"réponse vide (raison : {reason})"
    return text, None


def format_review(text: str, model: str, head_sha: str) -> str:
    short_sha = head_sha[:7] or "?"
    return (
        f"## 🤖 Revue IA (Gemini `{model}`) — commit `{short_sha}`\n\n"
        f"{text[:MAX_REVIEW_CHARS]}\n\n"
        "---\n"
        "<sub>Avis automatique basé uniquement sur le diff : il peut se tromper et ne "
        "remplace pas la relecture humaine. Consignes : `.github/ai-review/prompt.md`.</sub>\n"
    )


def main() -> int:
    if len(sys.argv) != 3:
        print("Usage : review.py <fichier_diff> <fichier_sortie>", file=sys.stderr)
        return 2
    diff_path, output_path = Path(sys.argv[1]), Path(sys.argv[2])

    diff = diff_path.read_text(encoding="utf-8", errors="replace")
    if not diff.strip():
        warning("Diff vide (ou seulement des fichiers exclus) : pas de revue.")
        return 0

    truncated = len(diff) > MAX_DIFF_CHARS
    if truncated:
        print(f"Diff de {len(diff)} caractères, tronqué à {MAX_DIFF_CHARS}.")
        diff = diff[:MAX_DIFF_CHARS]

    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        warning("Secret GEMINI_API_KEY absent : pas de revue. "
                "À définir dans Settings → Secrets and variables → Actions.")
        return 0

    model = os.environ.get("GEMINI_MODEL", "").strip().removeprefix("models/")
    if not model:
        error("Variable GEMINI_MODEL absente. À définir dans Settings → Secrets and "
              "variables → Actions → Variables (un modèle Flash avec un quota gratuit dans AI Studio).")
        return 1

    body = build_request_body(
        PROMPT_FILE.read_text(encoding="utf-8"),
        os.environ.get("PR_TITLE", ""),
        os.environ.get("PR_BODY", ""),
        diff,
        truncated,
    )

    try:
        data = call_gemini(api_key, model, body)
    except urllib.error.HTTPError as exc:
        details = exc.read().decode("utf-8", errors="replace")
        if exc.code == 429:
            warning("Quota gratuit Gemini dépassé : pas de revue pour ce push. "
                    "Relance le job plus tard (Re-run jobs).")
            return 0
        if exc.code == 404:
            error(f"Modèle « {model} » introuvable. Corrige la variable GEMINI_MODEL.")
            models = list_models(api_key)
            if models:
                print("Modèles disponibles avec cette clé :\n  " + "\n  ".join(models))
            return 1
        error(f"Erreur HTTP {exc.code} renvoyée par l'API Gemini.")
        print(details)
        return 1
    except (urllib.error.URLError, TimeoutError) as exc:
        error(f"API Gemini injoignable : {getattr(exc, 'reason', exc)}")
        return 1

    text, problem = extract_text(data)
    if text is None:
        warning(f"Gemini n'a pas produit de revue : {problem}.")
        return 0

    output_path.write_text(
        format_review(text, model, os.environ.get("HEAD_SHA", "")),
        encoding="utf-8",
    )
    print(f"Revue écrite dans {output_path}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
