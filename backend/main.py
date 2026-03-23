from fastapi import FastAPI, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import asyncio
import logging
import httpx
from datetime import datetime
from pydantic import BaseModel
from typing import List, Optional

from database import init_db, save_snapshot, get_history, get_latest_snapshot
from k8s_client import K8sClient

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)
k8s = K8sClient()

async def collect_metrics_loop():
    while True:
        try:
            data = await k8s.get_cluster_summary()
            await save_snapshot(data)
            logger.info(f"Snapshot saved at {datetime.utcnow().isoformat()}")
        except Exception as e:
            logger.error(f"Metrics collection error: {e}")
        await asyncio.sleep(60)

@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    task = asyncio.create_task(collect_metrics_loop())
    yield
    task.cancel()

app = FastAPI(title="K8s Monitor API", version="2.0.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

# ── Models ────────────────────────────────────────────────────────────────────

class ChatMessage(BaseModel):
    role: str
    content: str

class ChatRequest(BaseModel):
    messages: List[ChatMessage]
    system: Optional[str] = None
    api_key: Optional[str] = None

# ── AI proxy ──────────────────────────────────────────────────────────────────

def get_mock_response(user_msg: str) -> str:
    msg = user_msg.lower()
    if any(w in msg for w in ["crashloop", "crash", "crashing"]):
        return "**CrashLoopBackOff** means your container keeps crashing on startup and Kubernetes keeps restarting it.\n\n**Most common causes:**\n- Missing environment variable (DATABASE_URL, API_KEY, etc.)\n- Cannot connect to database or another service\n- Application bug causing immediate crash on start\n- Wrong CMD/ENTRYPOINT in Dockerfile\n\n**How to fix:**\n1. Click the **Logs** button 📄 on the pod row to see the crash error\n2. Look for lines with ERROR, FATAL, or 'Connection refused'\n3. Fix the root cause (add missing env var, fix config)\n4. Click **Restart Pod** 🔄 to restart after fixing\n\n**kubectl commands:**\n```\nkubectl logs <pod> -n <namespace> --previous\nkubectl describe pod <pod> -n <namespace>\n```"
    if any(w in msg for w in ["failed", "fail", "exit"]):
        return "**Failed** means the container ran and exited with a non-zero exit code (it gave up).\n\n**Common causes:**\n- A job/script completed with an error\n- Database migration failed\n- Missing file or wrong path\n\n**How to fix:**\n1. Click **Logs** 📄 on the pod — look for the exact error message\n2. Fix the underlying issue\n3. Click **Restart** 🔄 to retry\n\n```\nkubectl logs <pod> -n <namespace>\nkubectl delete pod <pod> -n <namespace>\n```"
    if "pending" in msg:
        return "**Pending** means the pod is waiting to be assigned to a node — it hasn't started yet.\n\n**Common causes:**\n- Not enough CPU or memory on nodes\n- No nodes available that match the pod's requirements\n- PersistentVolumeClaim not bound\n\n**How to fix:**\n1. `kubectl describe pod <pod> -n <namespace>` → check Events section\n2. `kubectl get nodes` → check if nodes are Ready\n3. Lower CPU/memory requests in your Deployment YAML"
    if any(w in msg for w in ["restart", "fix", "repair", "retry"]):
        return "**To restart a failed pod:**\n\n1. Find the pod in the **Pods** table\n2. Click the 🔄 **Restart** button in the Actions column\n3. Confirm the dialog\n\nThe pod will be deleted and automatically recreated by its Deployment.\n\n⚠️ **Important:** Fix the root cause first, otherwise it will fail again!\n\n**Via kubectl:**\n```\nkubectl delete pod <pod-name> -n <namespace>\n```"
    if any(w in msg for w in ["what is pod", "what are pods", "explain pod"]):
        return "A **Pod** is the smallest unit in Kubernetes — a wrapper around your running container.\n\n```\nYour Code → Docker Image → Container → Pod → K8s manages it\n```\n\n**Key facts:**\n- Each pod gets its own IP address\n- Pods are temporary — they can die and be recreated\n- A **Deployment** watches over pods and restarts them if they die\n- Usually 1 pod = 1 container = 1 running app\n\n**Pod statuses:**\n- 🟢 Running — healthy and working\n- 🟡 Pending — waiting to start\n- 🔴 Failed — crashed and gave up\n- 🔴 CrashLoopBackOff — keeps crashing repeatedly"
    if any(w in msg for w in ["scale", "replicas", "replica"]):
        return "**To scale a deployment:**\n\n```bash\n# Scale to 3 replicas\nkubectl scale deployment <name> -n <namespace> --replicas=3\n\n# Or patch directly\nkubectl patch deployment <name> -n <namespace> -p '{\"spec\":{\"replicas\":3}}'\n```\n\n**Auto-scaling:**\n```bash\nkubectl autoscale deployment <name> --min=2 --max=10 --cpu-percent=80\n```\n\nCheck current replicas in the **Deployments** tab of this dashboard."
    if any(w in msg for w in ["imagepull", "image pull", "errimagepull"]):
        return "**ImagePullBackOff** means Kubernetes cannot download your container image.\n\n**Causes:**\n- Image name/tag is wrong (typo)\n- Image doesn't exist in the registry\n- Private registry requires credentials\n- No internet access on the node\n\n**Fix:**\n1. Check the image name in your Deployment YAML\n2. Verify the image exists: `docker pull <image-name>`\n3. For private registries, create a pull secret:\n```\nkubectl create secret docker-registry regcred \\\n  --docker-server=<server> \\\n  --docker-username=<user> \\\n  --docker-password=<pass>\n```"
    return "I'm **K8s-GPT** running in demo mode! I can help with common Kubernetes questions.\n\nTry asking me:\n- \"Why is my pod in CrashLoopBackOff?\"\n- \"How do I fix a Failed pod?\"\n- \"What does Pending mean?\"\n- \"How do I restart a pod?\"\n- \"What is ImagePullBackOff?\"\n- \"How do I scale a deployment?\"\n\n**To enable full AI**, add your Anthropic API key in the ⚙️ settings panel in the header."

@app.post("/api/ai/chat")
async def ai_chat(req: ChatRequest):
    user_msg = req.messages[-1].content if req.messages else ""
    api_key  = (req.api_key or "").strip()

    if not api_key or not api_key.startswith("sk-ant-"):
        return {"content": [{"type": "text", "text": get_mock_response(user_msg)}]}

    try:
        async with httpx.AsyncClient(timeout=30) as client:
            resp = await client.post(
                "https://api.anthropic.com/v1/messages",
                headers={
                    "x-api-key": api_key,
                    "anthropic-version": "2023-06-01",
                    "content-type": "application/json",
                },
                json={
                    "model": "claude-opus-4-6",
                    "max_tokens": 1000,
                    "system": req.system or "You are a Kubernetes expert assistant.",
                    "messages": [{"role": m.role, "content": m.content} for m in req.messages],
                }
            )
            if resp.status_code != 200:
                return {"content": [{"type": "text", "text": f"API error {resp.status_code}. Check your API key.\n\n{get_mock_response(user_msg)}"}]}
            return resp.json()
    except Exception as e:
        return {"content": [{"type": "text", "text": get_mock_response(user_msg)}]}

# ── Cluster endpoints ─────────────────────────────────────────────────────────

@app.get("/health")
async def health():
    return {"status": "ok", "timestamp": datetime.utcnow().isoformat()}

@app.get("/api/cluster/summary")
async def cluster_summary():
    try: return await k8s.get_cluster_summary()
    except Exception as e: raise HTTPException(500, str(e))

@app.get("/api/namespaces")
async def list_namespaces():
    try: return await k8s.list_namespaces()
    except Exception as e: raise HTTPException(500, str(e))

@app.get("/api/pods")
async def list_pods(namespace: str = None):
    try: return await k8s.list_pods(namespace)
    except Exception as e: raise HTTPException(500, str(e))

@app.get("/api/deployments")
async def list_deployments(namespace: str = None):
    try: return await k8s.list_deployments(namespace)
    except Exception as e: raise HTTPException(500, str(e))

@app.get("/api/services")
async def list_services(namespace: str = None):
    try: return await k8s.list_services(namespace)
    except Exception as e: raise HTTPException(500, str(e))

@app.get("/api/history")
async def get_metrics_history(namespace: str = None, limit: int = 60):
    try: return await get_history(namespace=namespace, limit=limit)
    except Exception as e: raise HTTPException(500, str(e))

@app.get("/api/history/latest")
async def latest_snapshot():
    try: return await get_latest_snapshot()
    except Exception as e: raise HTTPException(500, str(e))

@app.post("/api/snapshot")
async def force_snapshot(background_tasks: BackgroundTasks):
    async def _snap():
        data = await k8s.get_cluster_summary()
        await save_snapshot(data)
    background_tasks.add_task(_snap)
    return {"message": "Snapshot triggered"}

@app.post("/api/pods/{namespace}/{pod_name}/restart")
async def restart_pod(namespace: str, pod_name: str):
    try:
        result = await k8s.delete_pod(namespace, pod_name)
        return {"message": f"Pod {pod_name} restarted successfully", "success": result}
    except Exception as e: raise HTTPException(500, str(e))

@app.get("/api/pods/{namespace}/{pod_name}/logs")
async def get_pod_logs(namespace: str, pod_name: str, lines: int = 50):
    try:
        logs = await k8s.get_pod_logs(namespace, pod_name, lines)
        return {"logs": logs, "pod": pod_name, "namespace": namespace}
    except Exception as e: raise HTTPException(500, str(e))

@app.get("/api/pods/{namespace}/{pod_name}/describe")
async def describe_pod(namespace: str, pod_name: str):
    try: return await k8s.describe_pod(namespace, pod_name)
    except Exception as e: raise HTTPException(500, str(e))

@app.get("/api/events")
async def get_events(namespace: str = None):
    try: return await k8s.get_events(namespace)
    except Exception as e: raise HTTPException(500, str(e))
