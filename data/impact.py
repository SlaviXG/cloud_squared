"""Refresh six daily PM10 station snapshots and the German solar forecast comparison."""

import json
import subprocess
from datetime import date, datetime, timedelta
from decimal import Decimal
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
UBA = "https://luftdaten.umweltbundesamt.de/api/air-data/v4/"
SMARD = "https://www.smard.de/app/chart_data/"
DAYS = [str(date(2024, 3, 28) + timedelta(days=i)) for i in range(6)]


def fetch(url):
    return json.loads(
        subprocess.check_output(["curl", "-fsSL", "--max-time", "45", url])
    )


def observations():
    stations = fetch(
        UBA + "stations/json?lang=en&date_from=2024-03-28&date_to=2024-04-02"
    )["data"]
    daily = fetch(
        UBA
        + "measures/json?date_from=2024-03-27&date_to=2024-04-04&component=1&scope=1&lang=en"
    )["data"]
    results = []
    for key, records in daily.items():
        s = stations[key]
        values = {dt[:10]: row[2] for dt, row in records.items() if row[:2] == [1, 1]}
        series = [values.get(d) for d in DAYS]
        if any(v is not None for v in series):
            results.append(
                {
                    "code": s[1],
                    "name": s[2],
                    "lon": float(s[7]),
                    "lat": float(s[8]),
                    "pm": series,
                }
            )
    return results


def solar():
    start = int(
        datetime(2024, 3, 30, tzinfo=ZoneInfo("Europe/Berlin")).timestamp() * 1000
    )
    urls = []

    def series(code, zone, resolution):
        url = SMARD + f"{code}/{zone}/{code}_{zone}_{resolution}_1711321200000.json"
        urls.append(url)
        return dict(fetch(url)["series"])

    forecast = series(125, "DE", "quarterhour")
    observed = series(4068, "DE", "quarterhour")
    price = series(4169, "DE-LU", "hour")
    rows = []
    for q in range(96):
        t = start + 900000 * q
        rows.append([forecast[t], observed[t], price[t - t % 3600000]])
    value = sum(
        (Decimal(str(f)) - Decimal(str(a))) * Decimal(str(p)) for f, a, p in rows
    )
    return {
        "quarterHours": rows,
        "dayAheadValueEUR": float(round(value, 2)),
        "urls": urls,
    }


if __name__ == "__main__":
    data = {"days": DAYS, "stations": observations(), "solar": solar()}
    print(
        "Stations",
        len(data["stations"]),
        "Day-ahead value EUR",
        data["solar"]["dayAheadValueEUR"],
    )
    (ROOT / "data/impact.json").write_text(
        json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n"
    )
