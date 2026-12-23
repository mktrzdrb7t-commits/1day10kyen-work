from __future__ import annotations

import json
import os
import time
import urllib.error
import urllib.request
from typing import Any, Dict, Optional


class GeminiClientError(RuntimeError):
    """Raised when the Gemini API call fails or returns invalid JSON."""


class GeminiClient:
    """Zero-dependency REST client for Gemini API supporting isolated system prompts."""

    API_BASE = "https://generativelanguage.googleapis.com/v1beta/models"

    def __init__(self, api_key: Optional[str] = None, model: str = "gemini-2.5-flash") -> None:
        self.api_key = api_key or os.environ.get("GEMINI_API_KEY", "").strip()
        self.model = os.environ.get("GEMINI_MODEL", model).strip()

    @property
    def is_configured(self) -> bool:
        return bool(self.api_key)

    def generate_json(
        self,
        system_instruction: str,
        user_prompt: str,
        temperature: float = 0.0,
        max_retries: int = 2,
    ) -> Dict[str, Any]:
        if not self.is_configured:
            raise GeminiClientError("GEMINI_API_KEY environment variable is not set.")

        url = f"{self.API_BASE}/{self.model}:generateContent?key={self.api_key}"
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

        last_err: Optional[Exception] = None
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
                candidates = parsed.get("candidates") or []
                if not candidates:
                    raise GeminiClientError(f"Empty candidates in Gemini response: {raw[:300]}")
                text = candidates[0]["content"]["parts"][0]["text"]
                return json.loads(text)
            except (urllib.error.HTTPError, urllib.error.URLError, KeyError, json.JSONDecodeError) as exc:
                last_err = exc
                if attempt < max_retries:
                    time.sleep(2 ** attempt)
                    continue
                break

        raise GeminiClientError(f"Gemini API request failed after retries: {last_err}")
