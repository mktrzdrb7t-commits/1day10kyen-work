from __future__ import annotations

import json
import os
import re
import time
import urllib.error
import urllib.request
from typing import Any, Dict, List, Optional, Tuple


class GeminiClientError(RuntimeError):
    """Raised when the Gemini API call fails or returns invalid JSON."""


class GeminiClient:
    """Zero-dependency REST client for Gemini API with automatic active-model resolution."""

    API_BASE = "https://generativelanguage.googleapis.com/v1beta/models"
    FALLBACK_MODELS = [
        "gemini-3.5-flash-lite",
        "gemini-3.0-flash",
        "gemini-2.5-flash-lite",
        "gemini-2.5-flash",
    ]

    def __init__(self, api_key: Optional[str] = None, model: Optional[str] = None) -> None:
        self.api_key = api_key or os.environ.get("GEMINI_API_KEY", "").strip()
        env_model = os.environ.get("GEMINI_MODEL", "").strip()
        self._explicit_model = (model or env_model or "").strip() or None
        self.model: Optional[str] = self._explicit_model
        self._resolved_candidates: Optional[List[str]] = None

    @property
    def is_configured(self) -> bool:
        return bool(self.api_key)

    @staticmethod
    def _rank_model(name: str) -> Optional[Tuple[int, int, int, int, str]]:
        """Score candidate models so the newest stable text Flash model is picked first."""
        short = name.removeprefix("models/").lower()
        if not short.startswith("gemini-"):
            return None
        excluded = (
            "embedding",
            "imagen",
            "veo",
            "tts",
            "audio",
            "live",
            "transcribe",
            "robotics",
            "computer-use",
            "deep-research",
            "aqa",
            "thinking-exp",
        )
        if any(tok in short for tok in excluded):
            return None

        match = re.match(r"gemini-(\d+)(?:\.(\d+))?", short)
        major = int(match.group(1)) if match else 0
        minor = int(match.group(2)) if (match and match.group(2)) else 0
        is_flash = 1 if "flash" in short else 0
        is_stable = 0 if ("preview" in short or "exp" in short) else 1
        # Prefer newest flash stable, then flash preview, then pro
        return (is_flash, is_stable, major, minor, short)

    def _discover_models(self) -> List[str]:
        if self._resolved_candidates is not None:
            return self._resolved_candidates

        candidates: List[str] = []
        if self._explicit_model:
            candidates.append(self._explicit_model.removeprefix("models/"))

        try:
            list_url = f"{self.API_BASE}?key={self.api_key}"
            req = urllib.request.Request(list_url, method="GET")
            with urllib.request.urlopen(req, timeout=20) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            ranked = []
            for m in data.get("models") or []:
                methods = m.get("supportedGenerationMethods") or []
                if "generateContent" not in methods:
                    continue
                score = self._rank_model(m.get("name", ""))
                if score is not None:
                    ranked.append((score, m["name"].removeprefix("models/")))
            ranked.sort(key=lambda item: item[0], reverse=True)
            for _, model_id in ranked:
                if model_id not in candidates:
                    candidates.append(model_id)
        except Exception as exc:
            print(f"[GeminiClient] Model discovery skipped ({exc}); using fallback list.")

        for fb in self.FALLBACK_MODELS:
            if fb not in candidates:
                candidates.append(fb)

        self._resolved_candidates = candidates
        return candidates

    def generate_json(
        self,
        system_instruction: str,
        user_prompt: str,
        temperature: float = 0.0,
        max_retries: int = 2,
    ) -> Dict[str, Any]:
        if not self.is_configured:
            raise GeminiClientError("GEMINI_API_KEY environment variable is not set.")

        payload = {
            "systemInstruction": {
                "parts": [{"text": system_instruction}],
            },
            "contents": [
                {
                    "role": "user",
                    "parts": [{"text": user_prompt}],
                }
            ],
            "generationConfig": {
                "temperature": temperature,
                "responseMimeType": "application/json",
            },
        }
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")

        candidates = self._discover_models()
        # Try already-known working model first
        if self.model and self.model in candidates:
            ordered_models = [self.model, *[m for m in candidates if m != self.model]]
        else:
            ordered_models = candidates

        last_err: Optional[Exception] = None
        for model_id in ordered_models[:5]:
            url = f"{self.API_BASE}/{model_id}:generateContent?key={self.api_key}"
            for attempt in range(max_retries + 1):
                req = urllib.request.Request(
                    url,
                    data=body,
                    headers={"Content-Type": "application/json; charset=utf-8"},
                    method="POST",
                )
                try:
                    with urllib.request.urlopen(req, timeout=60) as resp:
                        raw = resp.read().decode("utf-8")
                    parsed = json.loads(raw)
                    cand_list = parsed.get("candidates") or []
                    if not cand_list:
                        raise GeminiClientError(f"Empty candidates in Gemini response: {raw[:300]}")
                    text = cand_list[0]["content"]["parts"][0]["text"]
                    result = json.loads(text)
                    if self.model != model_id:
                        print(f"[GeminiClient] Selected active model: {model_id}")
                    self.model = model_id
                    return result
                except urllib.error.HTTPError as exc:
                    err_body = ""
                    try:
                        err_body = exc.read().decode("utf-8", errors="ignore")[:300]
                    except Exception:
                        pass
                    last_err = GeminiClientError(f"HTTP {exc.code} on model '{model_id}': {err_body or exc.reason}")
                    # 404 (deprecated/unavailable model) -> move straight to next model
                    if exc.code == 404:
                        print(f"[GeminiClient] Model '{model_id}' returned 404; trying next available model.")
                        break
                    if attempt < max_retries and exc.code in (429, 500, 502, 503, 504):
                        time.sleep(2 ** attempt)
                        continue
                    break
                except (urllib.error.URLError, KeyError, json.JSONDecodeError) as exc:
                    last_err = exc
                    if attempt < max_retries:
                        time.sleep(2 ** attempt)
                        continue
                    break

        raise GeminiClientError(f"Gemini API request failed after trying models {ordered_models[:5]}: {last_err}")
