"""
Model Deep Learning Lokal #2 buatan kita sendiri (PyTorch):
EnvironmentalRiskResNet — jaringan saraf residual tabular yang dilatih dari
3.000 data observasi 50 desa sintetis untuk memprediksi:
  1. Skor risiko lingkungan (0–100)
  2. Indeks keberlanjutan (0–100)
  3. Level risiko (Low / Moderate / High / Critical)
Dipakai langsung saat simulasi skenario intervensi (misal nambah PLTS atau kelola sampah).
"""

from __future__ import annotations

import json
import random
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import torch
import torch.nn as nn
from sklearn.metrics import accuracy_score, f1_score, mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from torch.utils.data import DataLoader, TensorDataset

NUMERIC_FEATURES = [
    "population",
    "area_km2",
    "rainfall_mm",
    "temperature_c",
    "humidity_pct",
    "extreme_weather_events",
    "water_availability_idx",
    "water_quality_idx",
    "household_water_access_pct",
    "electricity_access_pct",
    "renewable_capacity_kw",
    "outage_hours",
    "forest_cover_pct",
    "ndvi_vegetation_idx",
    "waste_managed_pct",
    "poverty_rate_pct",
]

PROFILE_CATEGORIES = [
    "Agricultural Village",
    "Coastal Village",
    "Highland Village",
    "Water-Stressed Village",
    "Mixed Rural Settlement",
]

RISK_LEVELS = ["Low", "Moderate", "High", "Critical"]


class EnvironmentalRiskResNet(nn.Module):
    """Tabular Residual Neural Network with Multi-Task Regression & Classification Heads."""

    def __init__(self, input_dim: int, hidden_dim: int = 128):
        super().__init__()
        self.stem = nn.Sequential(
            nn.Linear(input_dim, hidden_dim),
            nn.BatchNorm1d(hidden_dim),
            nn.SiLU(),
        )
        self.block1 = nn.Sequential(
            nn.Linear(hidden_dim, hidden_dim),
            nn.BatchNorm1d(hidden_dim),
            nn.SiLU(),
            nn.Dropout(0.15),
            nn.Linear(hidden_dim, hidden_dim),
            nn.BatchNorm1d(hidden_dim),
        )
        self.block2 = nn.Sequential(
            nn.Linear(hidden_dim, hidden_dim),
            nn.BatchNorm1d(hidden_dim),
            nn.SiLU(),
            nn.Dropout(0.15),
            nn.Linear(hidden_dim, hidden_dim),
            nn.BatchNorm1d(hidden_dim),
        )
        self.act = nn.SiLU()
        self.risk_reg_head = nn.Linear(hidden_dim, 1)
        self.sust_reg_head = nn.Linear(hidden_dim, 1)
        self.risk_cls_head = nn.Linear(hidden_dim, len(RISK_LEVELS))

    def forward(self, x: torch.Tensor) -> tuple[torch.Tensor, torch.Tensor, torch.Tensor]:
        h = self.stem(x)
        h = self.act(h + self.block1(h))
        h = self.act(h + self.block2(h))
        return (
            self.risk_reg_head(h).squeeze(-1),
            self.sust_reg_head(h).squeeze(-1),
            self.risk_cls_head(h),
        )


def _encode_features(df: pd.DataFrame, scaler: StandardScaler | None = None) -> tuple[np.ndarray, StandardScaler]:
    num_df = df[NUMERIC_FEATURES].copy()
    num_df = num_df.fillna(num_df.median(numeric_only=True))
    if scaler is None:
        scaler = StandardScaler()
        x_num = scaler.fit_transform(num_df.values.astype(np.float32))
    else:
        x_num = scaler.transform(num_df.values.astype(np.float32))

    prof_series = df["profile_type"].astype(str) if "profile_type" in df.columns else pd.Series(["Mixed Rural Settlement"] * len(df))
    x_cat = np.zeros((len(df), len(PROFILE_CATEGORIES)), dtype=np.float32)
    for i, val in enumerate(prof_series):
        if val in PROFILE_CATEGORIES:
            x_cat[i, PROFILE_CATEGORIES.index(val)] = 1.0
        else:
            x_cat[i, -1] = 1.0

    X = np.hstack([x_num.astype(np.float32), x_cat])
    return X, scaler


def train_risk_predictor_model(
    dataset_path: Path,
    model_dir: Path,
    epochs: int = 45,
    batch_size: int = 64,
    lr: float = 3e-3,
    seed: int = 42,
) -> dict[str, Any]:
    """Train PyTorch Tabular ResNet on the environmental dataset and save artifacts + metrics."""
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    model_dir.mkdir(parents=True, exist_ok=True)

    df = pd.read_csv(dataset_path)
    required = set(NUMERIC_FEATURES + ["environmental_risk_score", "sustainability_index", "risk_level"])
    missing = required - set(df.columns)
    if missing:
        raise ValueError(f"Dataset missing required columns for DL training: {sorted(missing)}")

    train_df, test_df = train_test_split(
        df, test_size=0.2, random_state=seed, stratify=df["risk_level"]
    )
    X_train, scaler = _encode_features(train_df, scaler=None)
    X_test, _ = _encode_features(test_df, scaler=scaler)

    y_risk_tr = train_df["environmental_risk_score"].values.astype(np.float32)
    y_sust_tr = train_df["sustainability_index"].values.astype(np.float32)
    y_cls_tr = np.array([RISK_LEVELS.index(v) for v in train_df["risk_level"]], dtype=np.int64)

    y_risk_te = test_df["environmental_risk_score"].values.astype(np.float32)
    y_sust_te = test_df["sustainability_index"].values.astype(np.float32)
    y_cls_te = np.array([RISK_LEVELS.index(v) for v in test_df["risk_level"]], dtype=np.int64)

    train_loader = DataLoader(
        TensorDataset(
            torch.tensor(X_train),
            torch.tensor(y_risk_tr),
            torch.tensor(y_sust_tr),
            torch.tensor(y_cls_tr),
        ),
        batch_size=batch_size,
        shuffle=True,
    )

    model = EnvironmentalRiskResNet(input_dim=X_train.shape[1], hidden_dim=128)
    optimizer = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=1e-3)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=epochs)
    mse = nn.MSELoss()
    ce = nn.CrossEntropyLoss()

    history = []
    for epoch in range(1, epochs + 1):
        model.train()
        total_loss = 0.0
        for bx, br, bs, bc in train_loader:
            optimizer.zero_grad()
            pr, ps, pc = model(bx)
            loss = mse(pr, br) + mse(ps, bs) + 12.0 * ce(pc, bc)
            loss.backward()
            optimizer.step()
            total_loss += loss.item() * len(bx)
        scheduler.step()

        if epoch % 9 == 0 or epoch == epochs:
            model.eval()
            with torch.no_grad():
                tr, ts, tc = model(torch.tensor(X_test))
                val_rmse = float(np.sqrt(mean_squared_error(y_risk_te, tr.numpy())))
                val_acc = float((tc.argmax(dim=1).numpy() == y_cls_te).mean())
            history.append({
                "epoch": epoch,
                "train_loss": round(total_loss / len(X_train), 4),
                "val_risk_rmse": round(val_rmse, 4),
                "val_risk_cls_acc": round(val_acc, 4),
            })

    # Final held-out test metrics
    model.eval()
    with torch.no_grad():
        pred_r, pred_s, pred_c = model(torch.tensor(X_test))
        pr_np = np.clip(pred_r.numpy(), 0.0, 100.0)
        ps_np = np.clip(pred_s.numpy(), 0.0, 100.0)
        pc_np = pred_c.argmax(dim=1).numpy()

    metrics = {
        "model_name": "RANAH EnvironmentalRiskResNet (PyTorch)",
        "architecture": "Tabular Residual MLP (21 -> 128 -> 2x ResBlock[BatchNorm+SiLU+Dropout] -> 3 Multi-Task Heads)",
        "dataset": str(dataset_path.name),
        "data_provenance": "SYNTHETIC",
        "total_rows": int(len(df)),
        "train_rows": int(len(train_df)),
        "test_rows": int(len(test_df)),
        "epochs": epochs,
        "seed": seed,
        "test_risk_rmse": round(float(np.sqrt(mean_squared_error(y_risk_te, pr_np))), 4),
        "test_risk_mae": round(float(mean_absolute_error(y_risk_te, pr_np)), 4),
        "test_risk_r2": round(float(r2_score(y_risk_te, pr_np)), 4),
        "test_sustainability_rmse": round(float(np.sqrt(mean_squared_error(y_sust_te, ps_np))), 4),
        "test_sustainability_r2": round(float(r2_score(y_sust_te, ps_np)), 4),
        "test_risk_level_accuracy": round(float(accuracy_score(y_cls_te, pc_np)), 4),
        "test_risk_level_macro_f1": round(float(f1_score(y_cls_te, pc_np, average="macro", zero_division=0)), 4),
        "training_history": history,
    }

    artifact_path = model_dir / "env_risk_resnet.pt"
    torch.save(
        {
            "model_state": model.state_dict(),
            "input_dim": int(X_train.shape[1]),
            "hidden_dim": 128,
            "numeric_features": NUMERIC_FEATURES,
            "profile_categories": PROFILE_CATEGORIES,
            "risk_levels": RISK_LEVELS,
            "scaler_mean": scaler.mean_.tolist(),
            "scaler_scale": scaler.scale_.tolist(),
            "feature_defaults": {
                col: round(float(df[col].median()), 3) for col in NUMERIC_FEATURES
            },
        },
        artifact_path,
    )
    metrics["artifact_path"] = str(artifact_path)
    (model_dir / "env_risk_metrics.json").write_text(
        json.dumps(metrics, indent=2), encoding="utf-8"
    )
    return metrics


class EnvironmentalRiskPredictor:
    """Inference & What-If intervention simulator backed by PyTorch EnvironmentalRiskResNet."""

    def __init__(self, model_dir: Path, dataset_path: Path):
        self.model_dir = model_dir
        self.dataset_path = dataset_path
        self.artifact_path = model_dir / "env_risk_resnet.pt"
        self.model: EnvironmentalRiskResNet | None = None
        self.scaler: StandardScaler | None = None
        self.feature_defaults: dict[str, float] = {}
        self.load()

    def load(self) -> None:
        if not self.artifact_path.exists():
            train_risk_predictor_model(self.dataset_path, self.model_dir)
        ckpt = torch.load(self.artifact_path, map_location="cpu", weights_only=False)
        scaler = StandardScaler()
        scaler.mean_ = np.array(ckpt["scaler_mean"], dtype=np.float64)
        scaler.scale_ = np.array(ckpt["scaler_scale"], dtype=np.float64)
        scaler.var_ = scaler.scale_ ** 2
        scaler.n_features_in_ = len(ckpt["numeric_features"])
        self.scaler = scaler
        self.feature_defaults = ckpt["feature_defaults"]

        model = EnvironmentalRiskResNet(
            input_dim=ckpt["input_dim"],
            hidden_dim=ckpt["hidden_dim"],
        )
        model.load_state_dict(ckpt["model_state"])
        model.eval()
        self.model = model

    def predict(self, inputs: dict[str, Any]) -> dict[str, Any]:
        if self.model is None or self.scaler is None:
            self.load()
        assert self.model is not None and self.scaler is not None

        row = dict(self.feature_defaults)
        for k in NUMERIC_FEATURES:
            if k in inputs and inputs[k] is not None:
                row[k] = float(inputs[k])
        row["profile_type"] = str(inputs.get("profile_type", "Mixed Rural Settlement"))

        df_in = pd.DataFrame([row])
        X, _ = _encode_features(df_in, scaler=self.scaler)
        with torch.no_grad():
            pr, ps, pc = self.model(torch.tensor(X))
            risk_score = float(np.clip(pr.item(), 0.0, 100.0))
            sust_score = float(np.clip(ps.item(), 0.0, 100.0))
            probs = torch.softmax(pc, dim=1)[0].numpy()
            cls_idx = int(np.argmax(probs))

        return {
            "environmental_risk_score": round(risk_score, 2),
            "sustainability_index": round(sust_score, 2),
            "risk_level": RISK_LEVELS[cls_idx],
            "risk_level_probabilities": {
                lvl: round(float(p), 4) for lvl, p in zip(RISK_LEVELS, probs)
            },
            "inputs_used": row,
            "model": "RANAH EnvironmentalRiskResNet (PyTorch Local DL)",
            "provenance": "SIMULATION_FROM_SYNTHETIC_TRAINED_MODEL",
        }

    def simulate_intervention(
        self, baseline: dict[str, Any], deltas: dict[str, float]
    ) -> dict[str, Any]:
        """Compare baseline vs post-intervention prediction using the PyTorch DL model."""
        base_pred = self.predict(baseline)
        intervened = dict(base_pred["inputs_used"])
        for k, delta in deltas.items():
            if k in NUMERIC_FEATURES:
                intervened[k] = max(0.0, float(intervened[k]) + float(delta))
                if k.endswith("_pct") or k.endswith("_idx"):
                    intervened[k] = min(100.0, intervened[k])
        new_pred = self.predict(intervened)

        return {
            "baseline": base_pred,
            "after_intervention": new_pred,
            "risk_reduction": round(
                base_pred["environmental_risk_score"] - new_pred["environmental_risk_score"], 2
            ),
            "sustainability_gain": round(
                new_pred["sustainability_index"] - base_pred["sustainability_index"], 2
            ),
            "applied_deltas": deltas,
            "model": "RANAH EnvironmentalRiskResNet (PyTorch Local DL)",
        }


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[2]
    res = train_risk_predictor_model(
        root / "storage" / "datasets" / "ranah_synthetic_villages.csv",
        root / "storage" / "models",
    )
    print(json.dumps(res, indent=2))
