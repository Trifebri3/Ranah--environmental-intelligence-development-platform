"""
Penghubung RANAH ke berbagai layanan AI (Gemini, Groq, OpenAI, Ollama, atau lokal).
File .env dibaca dinamis biar kalau ganti token gak usah ribet restart,
API key otomatis disensor kalau ada error, dan kalau satu model Gemini lagi sibuk/404
dia otomatis coba model cadangan sebelum jatuh ke jalur lokal.
"""

from __future__ import annotations

import os
import re
from typing import Any
import httpx
from dotenv import dotenv_values

from app.config import settings


class HybridLLMProvider:
    def __init__(self) -> None:
        self.active_provider_override: str | None = None
        self.last_error: str | None = None

    def _get_env(self, key: str, default: str = "") -> str:
        env_path = settings.base_dir / ".env"
        if env_path.exists():
            vals = dotenv_values(env_path)
            if key in vals and vals[key] is not None and str(vals[key]).strip():
                return str(vals[key]).strip()
        return (os.getenv(key) or getattr(settings, key.lower(), default) or default).strip()

    def get_status(self) -> dict[str, Any]:
        configured = {
            "gemini": bool(self._get_env("GEMINI_API_KEY")),
            "groq": bool(self._get_env("GROQ_API_KEY")),
            "openai": bool(self._get_env("OPENAI_API_KEY")),
            "ollama": self._check_ollama(),
            "local_dl_rag": True,
        }
        selected = self._resolve_provider(configured)
        return {
            "configured_mode": self.active_provider_override or self._get_env("AI_PROVIDER", "auto"),
            "resolved_provider": selected,
            "availability": configured,
            "last_error": self.last_error,
        }

    def _check_ollama(self) -> bool:
        try:
            base = self._get_env("OLLAMA_BASE_URL", "http://localhost:11434").rstrip("/")
            with httpx.Client(timeout=0.8) as client:
                r = client.get(f"{base}/api/tags")
                return r.status_code == 200
        except Exception:
            return False

    def _resolve_provider(self, avail: dict[str, bool] | None = None) -> str:
        mode = (self.active_provider_override or self._get_env("AI_PROVIDER", "auto")).lower()
        if mode == "local_only":
            return "local_dl_rag"
        if avail is None:
            avail = {
                "gemini": bool(self._get_env("GEMINI_API_KEY")),
                "groq": bool(self._get_env("GROQ_API_KEY")),
                "openai": bool(self._get_env("OPENAI_API_KEY")),
                "ollama": False,
            }
        if mode in {"gemini", "groq", "openai"} and avail.get(mode):
            return mode
        if mode == "ollama":
            return "ollama" if self._check_ollama() else "local_dl_rag"
        for p in ("gemini", "groq", "openai"):
            if avail.get(p):
                return p
        if self._check_ollama():
            return "ollama"
        return "local_dl_rag"

    def has_external_llm(self) -> bool:
        return self._resolve_provider() != "local_dl_rag"

    async def generate(
        self,
        system_prompt: str,
        messages: list[dict[str, str]],
        temperature: float = 0.25,
    ) -> tuple[str | None, str]:
        """Returns (response_text_or_None, provider_used). Cascading otomatis antar provider Cloud jika salah satu gagal."""
        mode = (self.active_provider_override or self._get_env("AI_PROVIDER", "auto")).lower()
        if mode == "local_only":
            return None, "local_dl_rag"

        avail = {
            "gemini": bool(self._get_env("GEMINI_API_KEY")),
            "groq": bool(self._get_env("GROQ_API_KEY")),
            "openai": bool(self._get_env("OPENAI_API_KEY")),
        }

        if mode in {"gemini", "groq", "openai"}:
            order = [mode] + [p for p in ("gemini", "groq", "openai") if p != mode and avail.get(p)]
        elif mode == "ollama":
            order = ["ollama"]
        else:
            order = [p for p in ("gemini", "groq", "openai") if avail.get(p)]

        if not order:
            if self._check_ollama():
                order = ["ollama"]
            else:
                return None, "local_dl_rag"

        errors: list[str] = []
        for provider in order:
            try:
                if provider == "gemini":
                    model = self._get_env("GEMINI_MODEL", "gemini-3-flash-preview")
                    text, used_model = await self._call_gemini(
                        self._get_env("GEMINI_API_KEY"), model, system_prompt, messages, temperature
                    )
                    self.last_error = None
                    return text, f"gemini:{used_model}"
                if provider == "groq":
                    model = self._get_env("GROQ_MODEL", "llama-3.3-70b-versatile")
                    text = await self._call_openai_compat(
                        base_url="https://api.groq.com/openai/v1",
                        api_key=self._get_env("GROQ_API_KEY"),
                        model=model,
                        system_prompt=system_prompt,
                        messages=messages,
                        temperature=temperature,
                    )
                    self.last_error = None
                    return text, f"groq:{model}"
                if provider == "openai":
                    base = self._get_env("OPENAI_BASE_URL") or "https://api.openai.com/v1"
                    model = self._get_env("OPENAI_MODEL", "gpt-4o-mini")
                    text = await self._call_openai_compat(
                        base_url=base,
                        api_key=self._get_env("OPENAI_API_KEY"),
                        model=model,
                        system_prompt=system_prompt,
                        messages=messages,
                        temperature=temperature,
                    )
                    self.last_error = None
                    return text, f"openai:{model}"
                if provider == "ollama":
                    model = self._get_env("OLLAMA_MODEL", "llama3.2")
                    text = await self._call_ollama(
                        self._get_env("OLLAMA_BASE_URL", "http://localhost:11434"),
                        model,
                        system_prompt,
                        messages,
                        temperature,
                    )
                    self.last_error = None
                    return text, f"ollama:{model}"
            except Exception as exc:
                safe_err = re.sub(r"([?&]key=)[^&\s'\"]+", r"\1***", str(exc))
                errors.append(f"{provider} error: {safe_err[:160]}")
                continue

        self.last_error = " | ".join(errors)[:300] if errors else None
        return None, "local_dl_rag (fallback)"

    async def _call_gemini(
        self, api_key: str, model: str, system_prompt: str, messages: list[dict[str, str]], temperature: float
    ) -> tuple[str, str]:
        contents = []
        for m in messages:
            role = "user" if m["role"] == "user" else "model"
            contents.append({"role": role, "parts": [{"text": m["content"]}]})

        payload = {
            "system_instruction": {"parts": [{"text": system_prompt}]},
            "contents": contents,
            "generationConfig": {"temperature": temperature, "maxOutputTokens": 1400},
        }
        candidates = list(dict.fromkeys([
            model,
            "gemini-3-flash-preview",
            "gemini-2.5-flash",
            "gemini-2.0-flash",
            "gemini-3.1-flash-lite",
            "gemini-flash-lite-latest",
        ]))
        last_exc: Exception | None = None
        async with httpx.AsyncClient(timeout=28.0) as client:
            for cand in candidates:
                url = (
                    f"https://generativelanguage.googleapis.com/v1beta/models/"
                    f"{cand}:generateContent?key={api_key}"
                )
                try:
                    resp = await client.post(url, json=payload)
                    resp.raise_for_status()
                    data = resp.json()
                    return data["candidates"][0]["content"]["parts"][0]["text"].strip(), cand
                except httpx.HTTPStatusError as exc:
                    last_exc = exc
                    if exc.response.status_code in {404, 429, 503}:
                        continue
                    raise
        assert last_exc is not None
        raise last_exc

    async def _call_openai_compat(
        self,
        base_url: str,
        api_key: str,
        model: str,
        system_prompt: str,
        messages: list[dict[str, str]],
        temperature: float,
    ) -> str:
        url = f"{base_url.rstrip('/')}/chat/completions"
        headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
        payload = {
            "model": model,
            "temperature": temperature,
            "max_tokens": 1400,
            "messages": [{"role": "system", "content": system_prompt}] + messages,
        }
        async with httpx.AsyncClient(timeout=28.0) as client:
            resp = await client.post(url, headers=headers, json=payload)
            resp.raise_for_status()
            data = resp.json()
            return data["choices"][0]["message"]["content"].strip()

    async def _call_ollama(
        self, base_url: str, model: str, system_prompt: str, messages: list[dict[str, str]], temperature: float
    ) -> str:
        url = f"{base_url.rstrip('/')}/api/chat"
        payload = {
            "model": model,
            "stream": False,
            "options": {"temperature": temperature},
            "messages": [{"role": "system", "content": system_prompt}] + messages,
        }
        async with httpx.AsyncClient(timeout=35.0) as client:
            resp = await client.post(url, json=payload)
            resp.raise_for_status()
            data = resp.json()
            return data["message"]["content"].strip()
