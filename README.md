# K8s Command Center v2 — AI-Powered Monitoring Dashboard

A production-grade Kubernetes monitoring dashboard with AI agent, real-time clock, theme switching, pod actions, and historical charts.

---

## What's New in v2

| Feature | Description |
|---------|-------------|
| 🤖 K8s-GPT AI Agent | Claude-powered chat assistant that knows your live cluster state |
| ⏱️ Live Clock | Seconds-accurate clock in the header, updates every second |
| 🎨 4 Themes | Dark, Light, Cyberpunk, Midnight — persisted in localStorage |
| 🔧 Pod Actions | View logs, describe pod, restart failed pods — all from the table |
| 📊 Bar Chart | Stacked pod status chart per namespace |
| ⚠️ Alert Banner | Automatic warning when failed pods detected, with AI fix button |
| 🏥 Health Ring | Animated SVG ring showing cluster health % |
| 📋 Events Tab | Live Kubernetes events with Warning badges |

---

## Project Structure

```
k8s-dashboard/
├── backend/
│   ├── main.py            # FastAPI + background scheduler + pod actions
│   ├── k8s_client.py      # K8s SDK wrapper (logs, describe, restart, events)
│   ├── database.py        # SQLite persistence
│   ├── requirements.txt
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── App.jsx        # Main dashboard with all features
│   │   ├── AIAgent.jsx    # K8s-GPT chat interface
│   │   ├── PodModal.jsx   # Pod logs / describe / restart modal
│   │   ├── themes.js      # 4 themes with CSS variable injection
│   │   ├── api.js         # All API calls
│   │   ├── index.css      # Global styles + animations
│   │   └── main.jsx
│   ├── index.html
│   ├── vite.config.js
│   ├── package.json
│   ├── nginx.conf
│   └── Dockerfile
├── k8s/
│   ├── 00-rbac.yaml
│   ├── 01-pvc.yaml
│   ├── 02-backend.yaml
│   └── 03-frontend.yaml
├── docker/
│   └── docker-compose.yml
└── README.md
```

---

## Quick Start (Windows PowerShell + Docker)

```powershell
# 1. Extract
Expand-Archive -Path "C:\Users\Santhosh S\Downloads\k8s-dashboard.zip" -DestinationPath "C:\Users\Santhosh S\Downloads\"

# 2. Go to docker folder
cd "C:\Users\Santhosh S\Downloads\k8s-dashboard\docker"

# 3. Build and run
docker compose up --build
```

Open browser: **http://localhost:3000**
API docs:      **http://localhost:8000/docs**

---

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Liveness check |
| GET | `/api/cluster/summary` | Full live cluster summary |
| GET | `/api/namespaces` | All namespaces |
| GET | `/api/pods?namespace=X` | Pods (optional filter) |
| GET | `/api/deployments?namespace=X` | Deployments |
| GET | `/api/services?namespace=X` | Services |
| GET | `/api/events?namespace=X` | K8s events |
| GET | `/api/history?namespace=X&limit=40` | Historical data |
| POST | `/api/snapshot` | Force a snapshot |
| POST | `/api/pods/{ns}/{name}/restart` | Delete/restart a pod |
| GET | `/api/pods/{ns}/{name}/logs` | Fetch pod logs |
| GET | `/api/pods/{ns}/{name}/describe` | Describe a pod |

---

## Deploy to Kubernetes

```bash
kubectl apply -f k8s/00-rbac.yaml
kubectl apply -f k8s/01-pvc.yaml
kubectl apply -f k8s/02-backend.yaml
kubectl apply -f k8s/03-frontend.yaml

kubectl -n k8s-monitor get pods
kubectl -n k8s-monitor port-forward svc/k8s-monitor-frontend 3000:80
```

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, Recharts, Vite, Lucide icons |
| AI Agent | Claude Sonnet (Anthropic API) |
| Backend | Python 3.11, FastAPI, asyncio |
| Database | SQLite via aiosqlite |
| K8s client | kubernetes Python SDK |
| Container | Docker, Nginx |
| Orchestration | Kubernetes (RBAC, PVC, Deployments, Services, Ingress) |
