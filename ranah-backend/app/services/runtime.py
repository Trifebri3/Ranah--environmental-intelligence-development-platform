"""
Singleton runtime container holding loaded PyTorch Deep Learning models,
Hybrid RAG engine, Hybrid LLM provider, and RANAH AI Orchestrator.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from app.ai.orchestrator.orchestrator import RanahOrchestrator
from app.ai.providers.llm_provider import HybridLLMProvider
from app.ai.rag.hybrid_rag import HybridRAGEngine
from app.config import settings
from app.ml.intent_classifier import IntentDomainPredictor, train_intent_domain_model
from app.ml.risk_predictor import EnvironmentalRiskPredictor, train_risk_predictor_model
from scripts.generate_synthetic_data import generate_dataset


class RanahRuntime:
    def __init__(self) -> None:
        self.initialized = False
        self.intent_model: IntentDomainPredictor | None = None
        self.risk_model: EnvironmentalRiskPredictor | None = None
        self.rag_engine: HybridRAGEngine | None = None
        self.llm_provider: HybridLLMProvider | None = None
        self.orchestrator: RanahOrchestrator | None = None
        self.default_dataset_path = settings.datasets_dir / "ranah_synthetic_villages.csv"

    def initialize(self) -> None:
        if self.initialized:
            return
        settings.storage_dir.mkdir(parents=True, exist_ok=True)
        settings.uploads_dir.mkdir(parents=True, exist_ok=True)
        settings.datasets_dir.mkdir(parents=True, exist_ok=True)
        settings.models_dir.mkdir(parents=True, exist_ok=True)

        # Ensure synthetic dataset exists
        if not self.default_dataset_path.exists():
            generate_dataset(settings.datasets_dir)

        # Load (or auto-train) both PyTorch local Deep Learning models
        self.intent_model = IntentDomainPredictor(settings.models_dir)
        self.risk_model = EnvironmentalRiskPredictor(settings.models_dir, self.default_dataset_path)

        # Load Hybrid RAG & ingest seed knowledge documents
        self.rag_engine = HybridRAGEngine(settings.storage_dir / "rag_index.json")
        self.rag_engine.ingest_seed_folder(settings.seed_knowledge_dir)

        # Hybrid LLM Provider & Orchestrator
        self.llm_provider = HybridLLMProvider()
        self.orchestrator = RanahOrchestrator(
            intent_model=self.intent_model,
            risk_model=self.risk_model,
            rag_engine=self.rag_engine,
            llm_provider=self.llm_provider,
            default_dataset_path=self.default_dataset_path,
        )
        self.initialized = True

    def get_model_metrics(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        im_path = settings.models_dir / "intent_domain_metrics.json"
        rm_path = settings.models_dir / "env_risk_metrics.json"
        if im_path.exists():
            out["intent_domain_net"] = json.loads(im_path.read_text(encoding="utf-8"))
        if rm_path.exists():
            out["env_risk_resnet"] = json.loads(rm_path.read_text(encoding="utf-8"))
        return out

    def retrain_models(
        self,
        target: str = "both",
        extra_intent_samples: list[tuple[str, str, str]] | None = None,
        dataset_path: Path | None = None,
    ) -> dict[str, Any]:
        results: dict[str, Any] = {}
        if target in {"both", "intent"}:
            results["intent_domain_net"] = train_intent_domain_model(
                settings.models_dir, extra_samples=extra_intent_samples
            )
            if self.intent_model:
                self.intent_model.load()
        if target in {"both", "risk"}:
            ds = dataset_path or self.default_dataset_path
            results["env_risk_resnet"] = train_risk_predictor_model(ds, settings.models_dir)
            if self.risk_model:
                self.risk_model.load()
        return results


runtime = RanahRuntime()
