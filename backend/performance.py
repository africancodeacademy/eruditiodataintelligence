"""Dataset-scoped performance plans, live learner counts and frozen reports."""
import json
import re
from datetime import date, datetime, timedelta, timezone

from fastapi import HTTPException
from pydantic import BaseModel, Field, model_validator
from backend.database import is_postgres

REGIONS = ["Free State", "Northern Cape", "North West", "GP North", "GP South"]
SECTORS = ["Personal Banking", "Agri Business", "Public Sector", "CC Programme", "UIHD", "CIB"]


def key(value):
    return re.sub(r"[^a-z0-9]", "", str(value or "").lower())


def region_name(value):
    aliases = {"fs": "Free State", "nc": "Northern Cape", "nw": "North West",
               "gautengnorth": "GP North", "gautengsouth": "GP South"}
    return aliases.get(key(value), next((r for r in REGIONS if key(r) == key(value)), str(value or "Unspecified")))


def sector_name(value):
    aliases = {"banking": "Personal Banking", "agribusiness": "Agri Business",
               "corporatecitizenship": "CC Programme", "cc": "CC Programme",
               "uihdpersonalbanking": "UIHD"}
    return aliases.get(key(value), next((s for s in SECTORS if key(s) == key(value)), str(value or "Unspecified")))


class Target(BaseModel):
    region: str = Field(min_length=1, max_length=100)
    sector: str = Field(min_length=1, max_length=100)
    target: int = Field(default=0, ge=0, le=10000000, strict=True)


class Plan(BaseModel):
    target: int = Field(default=0, ge=0, le=10000000, strict=True)
    period_start: date
    targets: list[Target] = Field(default_factory=list, max_length=500)
    region_mapping: dict[str, str] = Field(default_factory=dict, max_length=200)

    @model_validator(mode="after")
    def valid_plan(self):
        pairs = [(key(region_name(t.region)), key(sector_name(t.sector))) for t in self.targets]
        if len(set(pairs)) != len(pairs):
            raise ValueError("Use one target row per region and sector.")
        if sum(t.target for t in self.targets) > self.target:
            raise ValueError("Regional targets cannot exceed the overall target.")
        if any(not k.strip() or not v.strip() or len(k) > 100 or len(v) > 100
               for k, v in self.region_mapping.items()):
            raise ValueError("Region mappings must have non-empty names of at most 100 characters.")
        return self


def schema(conn):
    if is_postgres(conn):
        return
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS performance_plans (
          dataset_id TEXT PRIMARY KEY, plan_json TEXT NOT NULL, updated_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS performance_reports (
          id INTEGER PRIMARY KEY AUTOINCREMENT, dataset_id TEXT NOT NULL,
          created_at TEXT NOT NULL, report_json TEXT NOT NULL);
        CREATE INDEX IF NOT EXISTS idx_performance_reports_dataset ON performance_reports(dataset_id);
    """)


def register(app, db, require_dataset):
    def live(dataset_id):
        dataset = require_dataset(dataset_id)
        with db() as conn:
            schema(conn)
            stored = conn.execute("SELECT * FROM performance_plans WHERE dataset_id=?", (dataset_id,)).fetchone()
            today = datetime.now(timezone(timedelta(hours=2))).date()
            plan = Plan(**json.loads(stored["plan_json"])).model_dump(mode="json") if stored else {
                "target": 0, "period_start": today.isoformat(),
                "targets": [], "region_mapping": {}}
            # Match the Records tab: every retained row in the selected dataset.
            rows = conn.execute("SELECT province,sector,session_date,session_number FROM records WHERE dataset_id=?", (dataset_id,)).fetchall()
            if not stored:
                plan["target"] = len(rows)
            history = [{"id": r["id"], "created_at": r["created_at"],
                        "period_start": json.loads(r["report_json"])["period_start"],
                        "uploaded": json.loads(r["report_json"])["uploaded"]}
                       for r in conn.execute("SELECT * FROM performance_reports WHERE dataset_id=? ORDER BY id DESC", (dataset_id,))]
        groups = {}
        sessions = {}
        sources = set()
        for row in rows:
            source = str(row["province"] or "Unspecified")
            sources.add(source)
            region = plan["region_mapping"].get(source, region_name(source))
            sector = sector_name(row["sector"])
            groups[(region, sector)] = groups.get((region, sector), 0) + 1
            try:
                session_date = date.fromisoformat(str(row["session_date"] or "")[:10])
            except ValueError:
                continue
            session_key = (session_date.isoformat(), region, sector, str(row["session_number"] or ""))
            sessions[session_key] = sessions.get(session_key, 0) + 1
        session_rows = [dict(date=d, region=r, sector=s, session_number=n, students=count)
                        for (d, r, s, n), count in sorted(sessions.items())]
        pipeline = [s for s in session_rows if s["date"] > today.isoformat()]
        target_map = {(region_name(t["region"]), sector_name(t["sector"])): t for t in plan["targets"]}
        all_pairs = set(groups)
        details = []
        for region, sector in sorted(all_pairs):
            configured = target_map.get((region, sector), {})
            actual = groups.get((region, sector), 0)
            target = configured.get("target", actual)
            onboarded = actual
            details.append(dict(region=region, sector=sector, target=target, onboarded=onboarded,
                                uploaded=actual, variance=actual-target, outstanding=max(target-actual, 0),
                                upload_backlog=max(target-actual, 0)))
        regions = []
        reporting_regions = sorted({d["region"] for d in details})
        for region in reporting_regions:
            items = [d for d in details if d["region"] == region]
            totals = {k: sum(d[k] for d in items) for k in ("target", "onboarded", "uploaded", "outstanding", "upload_backlog")}
            regions.append(dict(region=region, **totals, sectors=items))
        uploaded = len(rows)
        plan["targets"] = [dict(region=d["region"],sector=d["sector"],target=d["target"],onboarded=d["onboarded"])
                           for d in details]
        start = date.fromisoformat(plan["period_start"])
        return dict(dataset_id=dataset_id, dataset_name=dataset["name"], **plan,
                    period_end=(start+timedelta(days=13)).isoformat(), uploaded=uploaded, onboarded=uploaded,
                    remaining=max(plan["target"]-uploaded, 0),
                    outstanding=max(plan["target"]-uploaded, 0), variance=uploaded-plan["target"],
                    achievement=round(uploaded / plan["target"] * 100, 1) if plan["target"] else None,
                    upload_percent=round(uploaded / plan["target"] * 100, 1) if plan["target"] else None,
                    pipeline=pipeline, sessions=session_rows, pipeline_total=sum(p["students"] for p in pipeline),
                    regions=regions, source_regions=sorted(sources), history=history,
                    available_regions=reporting_regions,
                    available_sectors=sorted({d["sector"] for d in details}),
                    updated_at=stored["updated_at"] if stored else None,
                    as_of=datetime.now(timezone.utc).isoformat())

    @app.get("/api/performance")
    def get_performance(dataset_id: str = "default"):
        return live(dataset_id)

    @app.put("/api/performance")
    def save_performance(payload: Plan, dataset_id: str = "default"):
        require_dataset(dataset_id)
        with db() as conn:
            schema(conn)
            conn.execute("INSERT INTO performance_plans VALUES (?,?,?) ON CONFLICT(dataset_id) DO UPDATE SET plan_json=excluded.plan_json,updated_at=excluded.updated_at",
                         (dataset_id, payload.model_dump_json(), datetime.now(timezone.utc).isoformat()))
        return live(dataset_id)

    @app.post("/api/performance/reports")
    def save_report(dataset_id: str = "default"):
        report = live(dataset_id)
        report.pop("history")
        with db() as conn:
            schema(conn)
            result = conn.execute("INSERT INTO performance_reports(dataset_id,created_at,report_json) VALUES (?,?,?)",
                                  (dataset_id, report["as_of"], json.dumps(report)))
        return {"id": result.lastrowid, "created_at": report["as_of"]}

    @app.get("/api/performance/reports/{report_id}")
    def get_report(report_id: int, dataset_id: str = "default"):
        require_dataset(dataset_id)
        with db() as conn:
            schema(conn)
            row = conn.execute("SELECT report_json FROM performance_reports WHERE id=? AND dataset_id=?", (report_id, dataset_id)).fetchone()
        if not row:
            raise HTTPException(404, "Report not found")
        return json.loads(row["report_json"])
