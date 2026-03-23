import aiosqlite
from datetime import datetime
from typing import Optional
import logging

logger  = logging.getLogger(__name__)
DB_PATH = "/data/k8s_monitor.db"

async def init_db():
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("""
            CREATE TABLE IF NOT EXISTS pod_snapshots (
                id               INTEGER PRIMARY KEY AUTOINCREMENT,
                timestamp        TEXT    NOT NULL,
                namespace        TEXT    NOT NULL,
                pod_count        INTEGER NOT NULL DEFAULT 0,
                running_pods     INTEGER NOT NULL DEFAULT 0,
                pending_pods     INTEGER NOT NULL DEFAULT 0,
                failed_pods      INTEGER NOT NULL DEFAULT 0,
                succeeded_pods   INTEGER NOT NULL DEFAULT 0,
                deployment_count INTEGER NOT NULL DEFAULT 0,
                service_count    INTEGER NOT NULL DEFAULT 0
            )
        """)
        await db.execute("CREATE INDEX IF NOT EXISTS idx_snapshots_ts_ns ON pod_snapshots (timestamp, namespace)")
        await db.commit()
    logger.info("Database initialised")

async def save_snapshot(cluster_data: dict):
    ts   = cluster_data.get("timestamp", datetime.utcnow().isoformat())
    rows = []
    for ns in cluster_data.get("namespaces", []):
        rows.append((ts, ns["namespace"], ns["pod_count"], ns["running"], ns["pending"], ns["failed"], ns.get("succeeded", 0), ns["deployment_count"], ns["service_count"]))
    async with aiosqlite.connect(DB_PATH) as db:
        await db.executemany("INSERT INTO pod_snapshots (timestamp,namespace,pod_count,running_pods,pending_pods,failed_pods,succeeded_pods,deployment_count,service_count) VALUES (?,?,?,?,?,?,?,?,?)", rows)
        await db.commit()

async def get_history(namespace: Optional[str] = None, limit: int = 60):
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        if namespace:
            cursor = await db.execute("SELECT * FROM pod_snapshots WHERE namespace=? ORDER BY timestamp DESC LIMIT ?", (namespace, limit))
        else:
            cursor = await db.execute("SELECT timestamp,'ALL' AS namespace,SUM(pod_count) AS pod_count,SUM(running_pods) AS running_pods,SUM(pending_pods) AS pending_pods,SUM(failed_pods) AS failed_pods,SUM(succeeded_pods) AS succeeded_pods,SUM(deployment_count) AS deployment_count,SUM(service_count) AS service_count FROM pod_snapshots GROUP BY timestamp ORDER BY timestamp DESC LIMIT ?", (limit,))
        rows = await cursor.fetchall()
        return [dict(r) for r in reversed(rows)]

async def get_latest_snapshot():
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        cursor = await db.execute("SELECT MAX(timestamp) AS latest FROM pod_snapshots")
        row = await cursor.fetchone()
        if not row or not row["latest"]:
            return {}
        ts = row["latest"]
        cursor = await db.execute("SELECT namespace,pod_count,running_pods,pending_pods,failed_pods,succeeded_pods,deployment_count,service_count FROM pod_snapshots WHERE timestamp=?", (ts,))
        rows = await cursor.fetchall()
        return {"timestamp": ts, "namespaces": [dict(r) for r in rows]}
