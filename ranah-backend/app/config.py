from __future__ import annotations

from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "RANAH Environmental Intelligence"
    app_env: str = "development"
    debug: bool = True
    secret_key: str = "ranah-dev-secret-change-in-production"

    database_url: str = "sqlite:///./storage/ranah.db"

    # AI Provider: auto | gemini | openai | groq | ollama | local_only
    ai_provider: str = "auto"

    gemini_api_key: str = ""
    gemini_model: str = "gemini-3-flash-preview"

    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"
    openai_base_url: str = ""

    groq_api_key: str = ""
    groq_model: str = "llama-3.3-70b-versatile"

    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "llama3.2"

    # Google Sign-In OAuth Client ID (opsional — kalau kosong otomatis pakai mode demo Google Sign-In)
    google_client_id: str = ""
    guest_chat_limit: int = 5

    cors_origins: str = "http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173"

    model_config = SettingsConfigDict(
        env_file=str(Path(__file__).resolve().parents[1] / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def base_dir(self) -> Path:
        return Path(__file__).resolve().parents[1]

    @property
    def storage_dir(self) -> Path:
        return self.base_dir / "storage"

    @property
    def models_dir(self) -> Path:
        return self.storage_dir / "models"

    @property
    def datasets_dir(self) -> Path:
        return self.storage_dir / "datasets"

    @property
    def uploads_dir(self) -> Path:
        return self.storage_dir / "uploads"

    @property
    def seed_knowledge_dir(self) -> Path:
        return self.storage_dir / "seed_knowledge"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()
