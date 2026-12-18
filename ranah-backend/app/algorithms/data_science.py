"""
RANAH Data Science Algorithms
Real statistical profiling, correlation analysis, K-Means clustering,
and Isolation Forest anomaly detection on environmental datasets.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import StandardScaler


def _load_df(file_path: Path) -> pd.DataFrame:
    ext = file_path.suffix.lower()
    if ext in {".xlsx", ".xls"}:
        return pd.read_excel(file_path)
    return pd.read_csv(file_path)


def profile_dataset(file_path: Path) -> dict[str, Any]:
    df = _load_df(file_path)
    num_cols = df.select_dtypes(include=[np.number]).columns.tolist()
    missing = {col: int(df[col].isna().sum()) for col in df.columns if df[col].isna().sum() > 0}

    summary_stats = {}
    for col in num_cols[:14]:
        s = df[col].dropna()
        if len(s) > 0:
            summary_stats[col] = {
                "mean": round(float(s.mean()), 2),
                "std": round(float(s.std()), 2),
                "min": round(float(s.min()), 2),
                "median": round(float(s.median()), 2),
                "max": round(float(s.max()), 2),
            }

    # Profile breakdown if RANAH synthetic schema is present
    profile_chart = None
    if "profile_type" in df.columns and "environmental_risk_score" in df.columns:
        grp = (
            df.groupby("profile_type")[
                ["environmental_risk_score", "sustainability_index", "water_availability_idx", "forest_cover_pct"]
            ]
            .mean()
            .round(2)
            .reset_index()
        )
        profile_chart = {
            "type": "bar",
            "title": "Rata-rata Risiko Lingkungan & Indeks Keberlanjutan per Profil Wilayah",
            "categories": grp["profile_type"].tolist(),
            "series": [
                {"name": "Environmental Risk Score", "data": grp["environmental_risk_score"].tolist()},
                {"name": "Sustainability Index", "data": grp["sustainability_index"].tolist()},
                {"name": "Water Availability Index", "data": grp["water_availability_idx"].tolist()},
            ],
        }

    # Top high-risk villages if present
    top_risk_villages = []
    if "village_name" in df.columns and "environmental_risk_score" in df.columns:
        v_grp = (
            df.groupby(["village_id", "village_name", "profile_type"])[
                ["environmental_risk_score", "sustainability_index", "water_availability_idx", "outage_hours"]
            ]
            .mean()
            .round(2)
            .sort_values("environmental_risk_score", ascending=False)
            .head(8)
            .reset_index()
        )
        top_risk_villages = v_grp.to_dict(orient="records")

    return {
        "filename": file_path.name,
        "rows": int(len(df)),
        "columns": int(len(df.columns)),
        "column_names": df.columns.tolist(),
        "numeric_columns": num_cols,
        "missing_values": missing,
        "summary_stats": summary_stats,
        "profile_chart": profile_chart,
        "top_risk_villages": top_risk_villages,
        "provenance": str(df["data_label"].iloc[0]) if "data_label" in df.columns and len(df) > 0 else "USER_UPLOADED",
    }


def analyze_correlations(file_path: Path, top_n: int = 8) -> dict[str, Any]:
    df = _load_df(file_path)
    num_df = df.select_dtypes(include=[np.number]).drop(columns=["year", "month"], errors="ignore")
    corr = num_df.corr().round(3)

    pairs = []
    cols = corr.columns.tolist()
    for i in range(len(cols)):
        for j in range(i + 1, len(cols)):
            val = corr.iloc[i, j]
            if pd.notna(val):
                pairs.append({
                    "var_a": cols[i],
                    "var_b": cols[j],
                    "pearson_r": round(float(val), 3),
                    "direction": "positif" if val >= 0 else "negatif",
                })
    pairs.sort(key=lambda x: abs(x["pearson_r"]), reverse=True)
    return {
        "method": "Pearson Correlation (SciPy/Pandas)",
        "top_correlations": pairs[:top_n],
    }


def run_kmeans_clustering(file_path: Path, n_clusters: int = 4) -> dict[str, Any]:
    df = _load_df(file_path)
    if "village_id" in df.columns:
        agg_cols = [
            c for c in [
                "environmental_risk_score",
                "sustainability_index",
                "water_availability_idx",
                "forest_cover_pct",
                "renewable_capacity_kw",
                "waste_managed_pct",
                "poverty_rate_pct",
            ]
            if c in df.columns
        ]
        work_df = df.groupby(["village_id", "village_name", "profile_type"])[agg_cols].mean().reset_index()
        feat_cols = agg_cols
    else:
        feat_cols = df.select_dtypes(include=[np.number]).columns.tolist()[:8]
        work_df = df[feat_cols].dropna().copy()

    k = max(2, min(n_clusters, len(work_df)))
    scaler = StandardScaler()
    X = scaler.fit_transform(work_df[feat_cols].fillna(0))
    km = KMeans(n_clusters=k, random_state=42, n_init=10)
    work_df["cluster"] = km.fit_predict(X)

    cluster_summary = []
    for cid in range(k):
        sub = work_df[work_df["cluster"] == cid]
        entry: dict[str, Any] = {
            "cluster_id": int(cid),
            "count": int(len(sub)),
            "centroid_means": {c: round(float(sub[c].mean()), 2) for c in feat_cols[:5]},
        }
        if "environmental_risk_score" in sub.columns:
            avg_risk = float(sub["environmental_risk_score"].mean())
            entry["label"] = (
                "Prioritas Kritis" if avg_risk >= 60
                else "Kerentanan Tinggi" if avg_risk >= 48
                else "Transisi Moderat" if avg_risk >= 36
                else "Relatif Tangguh"
            )
        else:
            entry["label"] = f"Klaster {cid + 1}"
        cluster_summary.append(entry)

    chart = {
        "type": "bar",
        "title": f"Segmentasi K-Means ({k} Klaster Wilayah)",
        "categories": [c["label"] for c in cluster_summary],
        "series": [
            {"name": "Jumlah Wilayah", "data": [c["count"] for c in cluster_summary]},
        ],
    }
    return {
        "method": "K-Means Clustering (Scikit-learn, random_state=42)",
        "n_clusters": k,
        "features_used": feat_cols,
        "clusters": cluster_summary,
        "chart": chart,
    }


def detect_anomalies(file_path: Path, contamination: float = 0.02) -> dict[str, Any]:
    df = _load_df(file_path)
    candidate_cols = [
        c for c in [
            "rainfall_mm",
            "temperature_c",
            "extreme_weather_events",
            "outage_hours",
            "water_quality_idx",
            "environmental_risk_score",
        ]
        if c in df.columns
    ]
    if len(candidate_cols) < 2:
        candidate_cols = df.select_dtypes(include=[np.number]).columns.tolist()[:6]

    clean = df[candidate_cols].fillna(df[candidate_cols].median(numeric_only=True))
    iso = IsolationForest(contamination=contamination, random_state=42)
    preds = iso.fit_predict(clean)
    scores = iso.decision_function(clean)

    df_out = df.copy()
    df_out["anomaly_score"] = np.round(-scores, 4)
    anomalies = df_out[preds == -1].sort_values("anomaly_score", ascending=False).head(10)

    display_cols = [
        c for c in ["village_id", "village_name", "date", "profile_type", "rainfall_mm", "outage_hours", "extreme_weather_events", "environmental_risk_score", "anomaly_score"]
        if c in anomalies.columns
    ]
    if not display_cols:
        display_cols = candidate_cols[:5] + ["anomaly_score"]

    return {
        "method": "Isolation Forest Anomaly Detection (Scikit-learn, random_state=42)",
        "features_used": candidate_cols,
        "total_rows_checked": int(len(df)),
        "anomalies_detected": int((preds == -1).sum()),
        "top_anomalies": anomalies[display_cols].to_dict(orient="records"),
    }
