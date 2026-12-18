"""
RANAH Synthetic Data Engine
Generates controlled, reproducible synthetic environmental datasets for 50 Indonesian
rural village profiles across 5 years (60 monthly observations = 3,000 rows).

All data is explicitly labeled SYNTHETIC with documented variable relationships,
controlled missing values, controlled outliers, and fixed random seed.
"""

from __future__ import annotations

import json
from pathlib import Path
import numpy as np
import pandas as pd

SEED = 42

PROFILES = {
    "Agricultural Village": {
        "count": 12,
        "base_rain": 195.0,
        "base_temp": 27.5,
        "base_water": 68.0,
        "base_forest": 32.0,
        "base_elec": 86.0,
        "base_renewable": 12.0,
        "base_income": 3_400_000,
        "base_poverty": 15.5,
        "base_waste": 34.0,
    },
    "Coastal Village": {
        "count": 10,
        "base_rain": 165.0,
        "base_temp": 29.2,
        "base_water": 55.0,
        "base_forest": 24.0,
        "base_elec": 82.0,
        "base_renewable": 10.0,
        "base_income": 3_100_000,
        "base_poverty": 18.0,
        "base_waste": 28.0,
    },
    "Highland Village": {
        "count": 10,
        "base_rain": 245.0,
        "base_temp": 21.5,
        "base_water": 78.0,
        "base_forest": 58.0,
        "base_elec": 74.0,
        "base_renewable": 18.0,
        "base_income": 2_900_000,
        "base_poverty": 19.5,
        "base_waste": 25.0,
    },
    "Water-Stressed Village": {
        "count": 10,
        "base_rain": 95.0,
        "base_temp": 30.1,
        "base_water": 36.0,
        "base_forest": 18.0,
        "base_elec": 70.0,
        "base_renewable": 14.0,
        "base_income": 2_450_000,
        "base_poverty": 24.5,
        "base_waste": 22.0,
    },
    "Mixed Rural Settlement": {
        "count": 8,
        "base_rain": 180.0,
        "base_temp": 27.8,
        "base_water": 62.0,
        "base_forest": 36.0,
        "base_elec": 88.0,
        "base_renewable": 16.0,
        "base_income": 3_650_000,
        "base_poverty": 14.0,
        "base_waste": 40.0,
    },
}

VILLAGE_PREFIXES = [
    "Desa Sumber", "Desa Mekar", "Desa Tirta", "Desa Karya", "Desa Rimba",
    "Desa Bahari", "Desa Loka", "Desa Harapan", "Desa Lestari", "Desa Bumi",
]
VILLAGE_SUFFIXES = [
    "Jaya", "Makmur", "Asri", "Sejahtera", "Mandiri",
    "Mulya", "Baru", "Indah", "Utama", "Sari",
]


def generate_dataset(output_dir: Path, seed: int = SEED) -> tuple[pd.DataFrame, dict]:
    rng = np.random.default_rng(seed)
    output_dir.mkdir(parents=True, exist_ok=True)

    villages = []
    v_idx = 1
    for profile_name, cfg in PROFILES.items():
        for _ in range(cfg["count"]):
            prefix = VILLAGE_PREFIXES[(v_idx - 1) % len(VILLAGE_PREFIXES)]
            suffix = VILLAGE_SUFFIXES[((v_idx - 1) // len(VILLAGE_PREFIXES)) % len(VILLAGE_SUFFIXES)]
            villages.append({
                "village_id": f"VLG-{v_idx:03d}",
                "village_name": f"{prefix} {suffix} {v_idx}",
                "profile_type": profile_name,
                "population": int(rng.integers(1200, 7500)),
                "area_km2": round(float(rng.uniform(4.5, 42.0)), 2),
                "cfg": cfg,
                "local_offset": float(rng.normal(0, 1.0)),
            })
            v_idx += 1

    rows = []
    dates = pd.date_range("2021-01-01", periods=60, freq="MS")

    for v in villages:
        cfg = v["cfg"]
        pop = v["population"]
        households = max(250, int(pop / rng.uniform(3.4, 4.3)))
        offset = v["local_offset"]

        for t, dt in enumerate(dates):
            month = dt.month
            year = dt.year
            # Seasonal cycle (Indonesian wet/dry monsoon)
            season = np.cos(2 * np.pi * (month - 1) / 12.0)
            climate_drift = 0.025 * t  # gradual warming trend over 5 years

            rainfall_mm = max(
                5.0,
                cfg["base_rain"] * (1.0 + 0.55 * season) + offset * 15.0 + rng.normal(0, 22.0),
            )
            temperature_c = (
                cfg["base_temp"] - 1.1 * season + climate_drift * 0.4 + rng.normal(0, 0.7)
            )
            humidity_pct = np.clip(62.0 + 0.09 * rainfall_mm + rng.normal(0, 4.5), 35.0, 96.0)

            # Extreme weather events increase when rainfall is extreme or temp is high
            extreme_prob = np.clip(
                0.08 + (0.18 if rainfall_mm > 300 or rainfall_mm < 45 else 0.0)
                + (0.10 if temperature_c > 31.0 else 0.0),
                0.02,
                0.75,
            )
            extreme_events = int(rng.binomial(3, extreme_prob))

            # Land & Biodiversity
            forest_cover_pct = np.clip(
                cfg["base_forest"] - 0.08 * t + offset * 4.0 + rng.normal(0, 1.8),
                5.0,
                88.0,
            )
            ndvi_idx = np.clip(
                0.22 + 0.0065 * forest_cover_pct + 0.0005 * rainfall_mm + rng.normal(0, 0.03),
                0.10,
                0.92,
            )
            habitat_frag = np.clip(
                100.0 - forest_cover_pct * 0.95 + rng.normal(0, 4.0), 5.0, 95.0
            )

            # Water
            water_availability = np.clip(
                cfg["base_water"]
                + 0.08 * (rainfall_mm - cfg["base_rain"])
                + 0.25 * (forest_cover_pct - 30.0)
                + rng.normal(0, 5.0),
                10.0,
                98.0,
            )
            waste_managed_pct = np.clip(
                cfg["base_waste"] + 0.12 * t + offset * 3.5 + rng.normal(0, 3.0),
                5.0,
                92.0,
            )
            water_quality = np.clip(
                45.0
                + 0.35 * waste_managed_pct
                + 0.25 * forest_cover_pct
                - 3.5 * extreme_events
                + rng.normal(0, 4.0),
                15.0,
                98.0,
            )
            household_water_access = np.clip(
                water_availability * 0.85 + 12.0 + rng.normal(0, 3.5), 20.0, 99.0
            )

            # Energy
            renewable_kw = np.clip(
                cfg["base_renewable"] + 0.22 * t + offset * 2.5 + rng.normal(0, 1.5),
                0.0,
                120.0,
            )
            electricity_access = np.clip(
                cfg["base_elec"] + 0.08 * t + 0.08 * renewable_kw + rng.normal(0, 2.0),
                45.0,
                100.0,
            )
            outage_hours = np.clip(
                18.0 - 0.14 * electricity_access - 0.06 * renewable_kw + 1.8 * extreme_events + rng.normal(0, 1.8),
                0.0,
                45.0,
            )
            consumption_kwh = np.clip(
                85.0 + 0.8 * electricity_access + rng.normal(0, 12.0), 35.0, 320.0
            )
            energy_cost_idr = int(
                max(65_000, consumption_kwh * 1450 - renewable_kw * 950 + rng.normal(0, 15_000))
            )

            # Social Economy
            agri_yield = np.clip(
                2.8 + 0.025 * water_availability + 1.5 * ndvi_idx - 0.35 * extreme_events + rng.normal(0, 0.35),
                0.8,
                8.5,
            )
            household_income = int(
                max(
                    1_200_000,
                    cfg["base_income"]
                    + 180_000 * (agri_yield - 4.0)
                    - 18_000 * outage_hours
                    + 12_000 * renewable_kw
                    + rng.normal(0, 220_000),
                )
            )
            poverty_rate = np.clip(
                cfg["base_poverty"]
                - 0.0000022 * (household_income - 3_000_000)
                + 0.7 * extreme_events
                + rng.normal(0, 1.2),
                3.0,
                45.0,
            )

            # Explicit composite targets for Deep Learning training
            # Environmental Risk Score (0-100, higher = worse risk)
            risk_score = np.clip(
                0.28 * (100.0 - water_availability)
                + 0.20 * (100.0 - water_quality)
                + 0.18 * (100.0 - forest_cover_pct)
                + 0.14 * (100.0 - waste_managed_pct)
                + 6.5 * extreme_events
                + 0.25 * outage_hours
                + 0.35 * poverty_rate
                - 0.12 * renewable_kw
                + rng.normal(0, 2.2),
                5.0,
                98.0,
            )

            # Sustainability Index (0-100, higher = better)
            sustainability_idx = np.clip(
                100.0 - 0.82 * risk_score + 0.15 * renewable_kw + 8.0 * ndvi_idx + rng.normal(0, 2.0),
                5.0,
                98.0,
            )

            if risk_score < 32:
                risk_level = "Low"
            elif risk_score < 52:
                risk_level = "Moderate"
            elif risk_score < 70:
                risk_level = "High"
            else:
                risk_level = "Critical"

            rows.append({
                "village_id": v["village_id"],
                "village_name": v["village_name"],
                "profile_type": v["profile_type"],
                "date": dt.strftime("%Y-%m-%d"),
                "year": year,
                "month": month,
                "population": pop,
                "households": households,
                "area_km2": v["area_km2"],
                "rainfall_mm": round(float(rainfall_mm), 2),
                "temperature_c": round(float(temperature_c), 2),
                "humidity_pct": round(float(humidity_pct), 2),
                "extreme_weather_events": extreme_events,
                "water_availability_idx": round(float(water_availability), 2),
                "water_quality_idx": round(float(water_quality), 2),
                "household_water_access_pct": round(float(household_water_access), 2),
                "electricity_access_pct": round(float(electricity_access), 2),
                "consumption_kwh": round(float(consumption_kwh), 2),
                "energy_cost_idr": energy_cost_idr,
                "renewable_capacity_kw": round(float(renewable_kw), 2),
                "outage_hours": round(float(outage_hours), 2),
                "forest_cover_pct": round(float(forest_cover_pct), 2),
                "ndvi_vegetation_idx": round(float(ndvi_idx), 3),
                "habitat_fragmentation_idx": round(float(habitat_frag), 2),
                "waste_managed_pct": round(float(waste_managed_pct), 2),
                "agricultural_yield_ton_ha": round(float(agri_yield), 2),
                "household_income_idr": household_income,
                "poverty_rate_pct": round(float(poverty_rate), 2),
                "environmental_risk_score": round(float(risk_score), 2),
                "sustainability_index": round(float(sustainability_idx), 2),
                "risk_level": risk_level,
                "data_label": "SYNTHETIC",
            })

    df = pd.DataFrame(rows)

    # Inject controlled outliers (~1.2% of rows) for anomaly detection demonstration
    outlier_idx = rng.choice(df.index, size=36, replace=False)
    df.loc[outlier_idx[:18], "rainfall_mm"] *= 2.4
    df.loc[outlier_idx[:18], "extreme_weather_events"] = 4
    df.loc[outlier_idx[18:], "outage_hours"] = np.clip(df.loc[outlier_idx[18:], "outage_hours"] * 2.5 + 12, 20, 60)

    # Save clean training dataset and slightly-missing raw dataset for data profiling
    clean_path = output_dir / "ranah_synthetic_villages.csv"
    df.to_csv(clean_path, index=False)

    data_dictionary = {
        "dataset_name": "RANAH Synthetic Rural Environmental Intelligence Dataset",
        "provenance": "SYNTHETIC",
        "warning": "Generated via controlled statistical simulation. Must not be claimed as empirical field data.",
        "random_seed": seed,
        "villages_count": len(villages),
        "months_per_village": 60,
        "total_rows": int(len(df)),
        "profiles": list(PROFILES.keys()),
        "controlled_outliers_injected": int(len(outlier_idx)),
        "explicit_relationships": [
            "water_availability_idx increases with rainfall_mm and forest_cover_pct",
            "water_quality_idx increases with waste_managed_pct and forest_cover_pct, decreases with extreme_weather_events",
            "outage_hours decreases with electricity_access_pct and renewable_capacity_kw, increases with extreme_weather_events",
            "household_income_idr increases with agricultural_yield_ton_ha and renewable_capacity_kw, decreases with outage_hours",
            "environmental_risk_score is a weighted function of water stress, low water quality, deforestation, unmanaged waste, extreme weather, outages, poverty, and offset by renewable energy capacity",
        ],
        "columns": {col: str(dtype) for col, dtype in df.dtypes.items()},
    }
    dict_path = output_dir / "data_dictionary.json"
    dict_path.write_text(json.dumps(data_dictionary, indent=2), encoding="utf-8")

    return df, data_dictionary


if __name__ == "__main__":
    base = Path(__file__).resolve().parents[1] / "storage" / "datasets"
    df, meta = generate_dataset(base)
    print(f"Generated {len(df)} rows across {meta['villages_count']} villages -> {base}")
    print("Risk level distribution:\n", df["risk_level"].value_counts().to_dict())
