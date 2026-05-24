from concurrent.futures import ThreadPoolExecutor, as_completed

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
import requests

app = FastAPI(title="FloodWatch API", version="2.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Free APIs only ────────────────────────────────────────────────────────────
FLOOD_API   = "https://flood-api.open-meteo.com/v1/flood"
WEATHER_API = "https://api.open-meteo.com/v1/forecast"


@app.get("/api/predict")
def predict_flood(lat: float, lon: float):
    """
    Returns flood risk prediction for a given lat/lon.
    Data sources: GloFAS (via Open-Meteo) + Open-Meteo weather — both 100% free.
    """
    if not (-90 <= lat <= 90) or not (-180 <= lon <= 180):
        raise HTTPException(status_code=422, detail="Coordinates out of range.")

    try:
        flood_params = {
            "latitude": lat, "longitude": lon,
            "daily": "river_discharge", "forecast_days": 7,
        }
        weather_params = {
            "latitude": lat, "longitude": lon,
            "daily": "precipitation_sum,soil_moisture_0_to_7cm,precipitation_probability_max",
            "timezone": "auto", "forecast_days": 7,
        }

        def fetch_flood():
            res = requests.get(FLOOD_API, params=flood_params, timeout=8)
            res.raise_for_status()
            return res.json()

        def fetch_weather():
            res = requests.get(WEATHER_API, params=weather_params, timeout=8)
            res.raise_for_status()
            return res.json()

        with ThreadPoolExecutor(max_workers=2) as pool:
            futures = {
                pool.submit(fetch_flood): "flood",
                pool.submit(fetch_weather): "weather",
            }
            flood_data = weather_data = None
            for future in as_completed(futures):
                if futures[future] == "flood":
                    flood_data = future.result()
                else:
                    weather_data = future.result()

    except requests.Timeout:
        raise HTTPException(status_code=504, detail="Upstream API timed out.")
    except requests.RequestException as e:
        raise HTTPException(status_code=502, detail=f"Upstream API error: {e}")

    # ── Extract series ────────────────────────────────────────────────────────
    discharge_series   = [x if x is not None else 0 for x in flood_data.get("daily", {}).get("river_discharge", [])]
    precip_series      = [x if x is not None else 0 for x in weather_data.get("daily", {}).get("precipitation_sum", [])]
    moisture_series    = [x if x is not None else 0 for x in weather_data.get("daily", {}).get("soil_moisture_0_to_7cm", [])]
    precip_prob_series = [x if x is not None else 0 for x in weather_data.get("daily", {}).get("precipitation_probability_max", [])]
    date_series        = weather_data.get("daily", {}).get("time", [])

    peak_discharge  = max(discharge_series, default=0)
    precipitation   = precip_series[0]   if precip_series   else 0
    soil_moisture   = moisture_series[0]  if moisture_series  else 0
    weekly_precip   = sum(precip_series)
    peak_precip_day = max(precip_series, default=0)
    avg_precip_prob = (sum(precip_prob_series) / len(precip_prob_series)) if precip_prob_series else 0

    # ── Composite risk model ──────────────────────────────────────────────────
    # Weights: precipitation 40%, soil moisture 30%, river discharge 30%
    risk_score = (precipitation * 0.4) + (soil_moisture * 100 * 0.3) + (peak_discharge * 0.3)

    flood_predicted = False
    risk_level = "Low"

    if risk_score > 45 or precipitation > 50 or peak_discharge > 12:
        flood_predicted = True
        risk_level = "High"
    elif risk_score > 25 or peak_discharge > 6 or precipitation > 25:
        risk_level = "Moderate"

    trend_up = len(discharge_series) > 3 and discharge_series[3] > discharge_series[0]
    high_discharge_days = sum(1 for v in discharge_series if v > 12)

    return {
        "location": {"lat": lat, "lon": lon},
        "metrics": {
            "peak_river_discharge_m3s":   round(peak_discharge, 2),
            "expected_precipitation_mm":  round(precipitation, 2),
            "soil_moisture_index":         round(soil_moisture, 3),
            "weekly_precipitation_mm":     round(weekly_precip, 1),
            "peak_precipitation_day_mm":   round(peak_precip_day, 1),
            "avg_precipitation_probability": round(avg_precip_prob, 1),
        },
        "prediction": {
            "flood_predicted":    flood_predicted,
            "risk_level":         risk_level,
            "composite_risk_score": round(risk_score, 2),
        },
        "forecast": {
            "dates":             date_series,
            "river_discharge":   [round(v, 2) for v in discharge_series],
            "precipitation":     [round(v, 2) for v in precip_series],
            "precip_probability":[round(v, 1) for v in precip_prob_series],
            "trend_rising":      trend_up,
            "high_discharge_days": high_discharge_days,
        },
    }


@app.get("/api/health")
def health():
    return {"status": "ok", "version": "2.1.0"}