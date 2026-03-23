import asyncio
from datetime import datetime
from typing import Optional
import logging

logger = logging.getLogger(__name__)

try:
    from kubernetes import client, config
    from kubernetes.client.rest import ApiException
    try:
        config.load_incluster_config()
        logger.info("Loaded in-cluster K8s config")
    except config.ConfigException:
        config.load_kube_config()
        logger.info("Loaded local kubeconfig")
    K8S_AVAILABLE = True
except Exception as e:
    logger.warning(f"K8s config not available: {e}. Using mock data.")
    K8S_AVAILABLE = False


MOCK_DATA = {
    "namespaces": ["default", "kube-system", "monitoring", "production", "staging"],
    "pods": {
        "default": [
            {"name": "nginx-7d8f9b-xk2p", "status": "Running", "ready": "1/1", "restarts": 0, "age": "3d", "node": "node-1", "ip": "10.0.0.5"},
            {"name": "redis-6c4f8d-mn3q", "status": "Running", "ready": "1/1", "restarts": 1, "age": "5d", "node": "node-2", "ip": "10.0.0.6"},
            {"name": "api-server-5b7c9d-pq4r", "status": "Pending", "ready": "0/1", "restarts": 0, "age": "12m", "node": "", "ip": ""},
        ],
        "production": [
            {"name": "web-app-79d5f-abc12", "status": "Running", "ready": "3/3", "restarts": 0, "age": "7d", "node": "node-1", "ip": "10.0.1.10"},
            {"name": "worker-6b8d9-def34", "status": "Running", "ready": "2/2", "restarts": 2, "age": "2d", "node": "node-3", "ip": "10.0.1.11"},
            {"name": "cron-job-4f7a2-ghi56", "status": "Succeeded", "ready": "0/1", "restarts": 0, "age": "1h", "node": "node-2", "ip": "10.0.1.12"},
            {"name": "db-migration-8c3e1-jkl78", "status": "Failed", "ready": "0/1", "restarts": 3, "age": "30m", "node": "node-1", "ip": ""},
        ],
        "staging": [
            {"name": "frontend-5d9c7-mno90", "status": "Running", "ready": "1/1", "restarts": 0, "age": "1d", "node": "node-2", "ip": "10.0.2.5"},
            {"name": "backend-3f8b2-pqr12", "status": "CrashLoopBackOff", "ready": "0/1", "restarts": 8, "age": "2h", "node": "node-3", "ip": "10.0.2.6"},
        ],
        "monitoring": [
            {"name": "prometheus-0", "status": "Running", "ready": "1/1", "restarts": 0, "age": "14d", "node": "node-1", "ip": "10.0.3.2"},
            {"name": "grafana-7c5d9-stu34", "status": "Running", "ready": "1/1", "restarts": 0, "age": "14d", "node": "node-2", "ip": "10.0.3.3"},
            {"name": "alertmanager-0", "status": "Running", "ready": "1/1", "restarts": 1, "age": "10d", "node": "node-3", "ip": "10.0.3.4"},
        ],
        "kube-system": [
            {"name": "coredns-6d8c9f-vwx56", "status": "Running", "ready": "1/1", "restarts": 0, "age": "30d", "node": "node-1", "ip": "10.96.0.10"},
            {"name": "kube-proxy-yz789", "status": "Running", "ready": "1/1", "restarts": 0, "age": "30d", "node": "node-2", "ip": "10.96.0.11"},
        ],
    },
    "deployments": {
        "default": [
            {"name": "nginx", "ready": "1/1", "up_to_date": 1, "available": 1, "age": "3d"},
            {"name": "redis", "ready": "1/1", "up_to_date": 1, "available": 1, "age": "5d"},
        ],
        "production": [
            {"name": "web-app", "ready": "3/3", "up_to_date": 3, "available": 3, "age": "7d"},
            {"name": "worker", "ready": "2/2", "up_to_date": 2, "available": 2, "age": "2d"},
        ],
        "staging": [
            {"name": "frontend", "ready": "1/1", "up_to_date": 1, "available": 1, "age": "1d"},
            {"name": "backend", "ready": "0/1", "up_to_date": 0, "available": 0, "age": "2h"},
        ],
        "monitoring": [
            {"name": "grafana", "ready": "1/1", "up_to_date": 1, "available": 1, "age": "14d"},
        ],
        "kube-system": [
            {"name": "coredns", "ready": "2/2", "up_to_date": 2, "available": 2, "age": "30d"},
        ],
    },
    "services": {
        "default": [
            {"name": "kubernetes", "type": "ClusterIP", "cluster_ip": "10.96.0.1", "ports": "443/TCP", "age": "30d"},
            {"name": "nginx-svc", "type": "LoadBalancer", "cluster_ip": "10.96.0.20", "ports": "80:30080/TCP", "age": "3d"},
        ],
        "production": [
            {"name": "web-app-svc", "type": "LoadBalancer", "cluster_ip": "10.96.1.10", "ports": "80:31080/TCP,443:31443/TCP", "age": "7d"},
            {"name": "db-svc", "type": "ClusterIP", "cluster_ip": "10.96.1.11", "ports": "5432/TCP", "age": "7d"},
        ],
        "monitoring": [
            {"name": "prometheus", "type": "NodePort", "cluster_ip": "10.96.3.2", "ports": "9090:30090/TCP", "age": "14d"},
            {"name": "grafana", "type": "NodePort", "cluster_ip": "10.96.3.3", "ports": "3000:30300/TCP", "age": "14d"},
        ],
        "staging": [
            {"name": "frontend-svc", "type": "ClusterIP", "cluster_ip": "10.96.2.5", "ports": "80/TCP", "age": "1d"},
        ],
        "kube-system": [
            {"name": "kube-dns", "type": "ClusterIP", "cluster_ip": "10.96.0.10", "ports": "53/UDP,53/TCP", "age": "30d"},
        ],
    },
    "events": [
        {"namespace": "staging", "type": "Warning", "reason": "BackOff", "object": "pod/backend-3f8b2-pqr12", "message": "Back-off restarting failed container", "age": "2m"},
        {"namespace": "production", "type": "Warning", "reason": "Failed", "object": "pod/db-migration-8c3e1-jkl78", "message": "Error: ImagePullBackOff", "age": "5m"},
        {"namespace": "default", "type": "Normal", "reason": "Scheduled", "object": "pod/api-server-5b7c9d-pq4r", "message": "Successfully assigned pod to node-1", "age": "12m"},
        {"namespace": "monitoring", "type": "Normal", "reason": "Pulled", "object": "pod/prometheus-0", "message": "Container image pulled successfully", "age": "14d"},
    ],
    "mock_logs": {
        "Running": [
            "[2024-03-20 10:00:01] INFO  Server started on port 8080",
            "[2024-03-20 10:00:02] INFO  Connected to database successfully",
            "[2024-03-20 10:00:05] INFO  Health check passed",
            "[2024-03-20 10:01:00] INFO  Processed 142 requests",
            "[2024-03-20 10:02:00] INFO  Memory usage: 128MB / 256MB",
        ],
        "CrashLoopBackOff": [
            "[2024-03-20 10:00:01] INFO  Starting application...",
            "[2024-03-20 10:00:02] ERROR Cannot connect to database: Connection refused",
            "[2024-03-20 10:00:02] ERROR DATABASE_URL environment variable not set",
            "[2024-03-20 10:00:03] FATAL Application startup failed",
            "[2024-03-20 10:00:03] ERROR exit code 1",
        ],
        "Failed": [
            "[2024-03-20 09:55:01] INFO  Running database migration...",
            "[2024-03-20 09:55:02] INFO  Connecting to postgres://db-svc:5432/mydb",
            "[2024-03-20 09:55:05] ERROR Migration failed: relation 'users' already exists",
            "[2024-03-20 09:55:05] ERROR Rollback initiated",
            "[2024-03-20 09:55:06] FATAL Migration aborted with exit code 1",
        ],
    }
}


def _status_counts(pods):
    running   = sum(1 for p in pods if p["status"] == "Running")
    pending   = sum(1 for p in pods if p["status"] == "Pending")
    failed    = sum(1 for p in pods if p["status"] in ("Failed", "CrashLoopBackOff"))
    succeeded = sum(1 for p in pods if p["status"] == "Succeeded")
    return running, pending, failed, succeeded


class K8sClient:
    def __init__(self):
        self.available = K8S_AVAILABLE
        if K8S_AVAILABLE:
            self.v1      = client.CoreV1Api()
            self.apps_v1 = client.AppsV1Api()

    async def list_namespaces(self):
        if not self.available:
            return [{"name": ns, "status": "Active", "age": "30d"} for ns in MOCK_DATA["namespaces"]]
        try:
            ns_list = await asyncio.to_thread(self.v1.list_namespace)
            return [{"name": ns.metadata.name, "status": ns.status.phase, "age": "n/a"} for ns in ns_list.items]
        except ApiException as e:
            logger.error(f"K8s error listing namespaces: {e}")
            raise

    async def list_pods(self, namespace: Optional[str] = None):
        if not self.available:
            if namespace:
                return MOCK_DATA["pods"].get(namespace, [])
            return [p for ns_pods in MOCK_DATA["pods"].values() for p in ns_pods]
        try:
            if namespace:
                pod_list = await asyncio.to_thread(self.v1.list_namespaced_pod, namespace)
            else:
                pod_list = await asyncio.to_thread(self.v1.list_pod_for_all_namespaces)
            return [
                {
                    "name": p.metadata.name,
                    "namespace": p.metadata.namespace,
                    "status": p.status.phase or "Unknown",
                    "ready": f"{sum(1 for c in (p.status.container_statuses or []) if c.ready)}/{len(p.spec.containers)}",
                    "restarts": sum(c.restart_count for c in (p.status.container_statuses or [])),
                    "node": p.spec.node_name or "",
                    "ip": p.status.pod_ip or "",
                }
                for p in pod_list.items
            ]
        except ApiException as e:
            logger.error(f"K8s error listing pods: {e}")
            raise

    async def list_deployments(self, namespace: Optional[str] = None):
        if not self.available:
            if namespace:
                return MOCK_DATA["deployments"].get(namespace, [])
            return [d for ns_deps in MOCK_DATA["deployments"].values() for d in ns_deps]
        try:
            if namespace:
                dep_list = await asyncio.to_thread(self.apps_v1.list_namespaced_deployment, namespace)
            else:
                dep_list = await asyncio.to_thread(self.apps_v1.list_deployment_for_all_namespaces)
            return [
                {
                    "name": d.metadata.name,
                    "namespace": d.metadata.namespace,
                    "ready": f"{d.status.ready_replicas or 0}/{d.spec.replicas or 0}",
                    "up_to_date": d.status.updated_replicas or 0,
                    "available": d.status.available_replicas or 0,
                }
                for d in dep_list.items
            ]
        except ApiException as e:
            logger.error(f"K8s error listing deployments: {e}")
            raise

    async def list_services(self, namespace: Optional[str] = None):
        if not self.available:
            if namespace:
                return MOCK_DATA["services"].get(namespace, [])
            return [s for ns_svcs in MOCK_DATA["services"].values() for s in ns_svcs]
        try:
            if namespace:
                svc_list = await asyncio.to_thread(self.v1.list_namespaced_service, namespace)
            else:
                svc_list = await asyncio.to_thread(self.v1.list_service_for_all_namespaces)
            return [
                {
                    "name": s.metadata.name,
                    "namespace": s.metadata.namespace,
                    "type": s.spec.type,
                    "cluster_ip": s.spec.cluster_ip or "",
                    "ports": ", ".join(f"{p.port}/{p.protocol}" for p in (s.spec.ports or [])),
                }
                for s in svc_list.items
            ]
        except ApiException as e:
            logger.error(f"K8s error listing services: {e}")
            raise

    async def get_events(self, namespace: Optional[str] = None):
        if not self.available:
            events = MOCK_DATA["events"]
            if namespace:
                events = [e for e in events if e["namespace"] == namespace]
            return events
        try:
            if namespace:
                ev_list = await asyncio.to_thread(self.v1.list_namespaced_event, namespace)
            else:
                ev_list = await asyncio.to_thread(self.v1.list_event_for_all_namespaces)
            return [
                {
                    "namespace": e.metadata.namespace,
                    "type": e.type,
                    "reason": e.reason,
                    "object": f"{e.involved_object.kind}/{e.involved_object.name}",
                    "message": e.message,
                    "age": str(e.last_timestamp),
                }
                for e in ev_list.items
            ]
        except ApiException as e:
            logger.error(f"K8s error getting events: {e}")
            raise

    async def get_pod_logs(self, namespace: str, pod_name: str, lines: int = 50):
        if not self.available:
            all_pods = [p for ns_pods in MOCK_DATA["pods"].values() for p in ns_pods]
            pod = next((p for p in all_pods if p["name"] == pod_name), None)
            status = pod["status"] if pod else "Running"
            log_key = status if status in MOCK_DATA["mock_logs"] else "Running"
            return "\n".join(MOCK_DATA["mock_logs"][log_key])
        try:
            logs = await asyncio.to_thread(
                self.v1.read_namespaced_pod_log,
                name=pod_name, namespace=namespace, tail_lines=lines
            )
            return logs
        except ApiException as e:
            logger.error(f"K8s error getting pod logs: {e}")
            raise

    async def describe_pod(self, namespace: str, pod_name: str):
        if not self.available:
            all_pods = [p for ns_pods in MOCK_DATA["pods"].values() for p in ns_pods]
            pod = next((p for p in all_pods if p["name"] == pod_name), {"name": pod_name, "status": "Unknown"})
            return {
                "name": pod["name"],
                "namespace": namespace,
                "status": pod.get("status", "Unknown"),
                "node": pod.get("node", "node-1"),
                "ip": pod.get("ip", "10.0.0.1"),
                "restarts": pod.get("restarts", 0),
                "conditions": [
                    {"type": "Initialized", "status": "True"},
                    {"type": "Ready", "status": "True" if pod.get("status") == "Running" else "False"},
                    {"type": "ContainersReady", "status": "True" if pod.get("status") == "Running" else "False"},
                    {"type": "PodScheduled", "status": "True"},
                ],
                "containers": [
                    {
                        "name": pod["name"].split("-")[0],
                        "image": f"docker.io/library/{pod['name'].split('-')[0]}:latest",
                        "state": pod.get("status", "Unknown"),
                        "restarts": pod.get("restarts", 0),
                    }
                ],
                "events": [e for e in MOCK_DATA["events"] if pod_name in e.get("object", "")],
            }
        try:
            p = await asyncio.to_thread(self.v1.read_namespaced_pod, name=pod_name, namespace=namespace)
            return {
                "name": p.metadata.name,
                "namespace": p.metadata.namespace,
                "status": p.status.phase,
                "node": p.spec.node_name,
                "ip": p.status.pod_ip,
                "conditions": [{"type": c.type, "status": c.status} for c in (p.status.conditions or [])],
                "containers": [
                    {
                        "name": c.name,
                        "image": c.image,
                        "state": list(c.state.to_dict().keys())[0] if c.state else "unknown",
                        "restarts": c.restart_count,
                    }
                    for c in (p.status.container_statuses or [])
                ],
            }
        except ApiException as e:
            logger.error(f"K8s error describing pod: {e}")
            raise

    async def delete_pod(self, namespace: str, pod_name: str):
        if not self.available:
            logger.info(f"Mock: deleted pod {pod_name} in {namespace}")
            return True
        try:
            await asyncio.to_thread(self.v1.delete_namespaced_pod, name=pod_name, namespace=namespace)
            return True
        except ApiException as e:
            logger.error(f"K8s error deleting pod: {e}")
            raise

    async def get_cluster_summary(self):
        namespaces = await self.list_namespaces()
        ns_names   = [n["name"] for n in namespaces]
        namespace_stats = []
        total_pods = total_running = total_pending = total_failed = 0

        for ns in ns_names:
            pods        = await self.list_pods(ns)
            deployments = await self.list_deployments(ns)
            services    = await self.list_services(ns)
            running, pending, failed, succeeded = _status_counts(pods)

            total_pods    += len(pods)
            total_running += running
            total_pending += pending
            total_failed  += failed

            namespace_stats.append({
                "namespace":        ns,
                "pod_count":        len(pods),
                "running":          running,
                "pending":          pending,
                "failed":           failed,
                "succeeded":        succeeded,
                "deployment_count": len(deployments),
                "service_count":    len(services),
            })

        return {
            "timestamp": datetime.utcnow().isoformat(),
            "cluster": {
                "namespace_count": len(namespaces),
                "total_pods":      total_pods,
                "running_pods":    total_running,
                "pending_pods":    total_pending,
                "failed_pods":     total_failed,
                "health_pct":      round((total_running / total_pods * 100) if total_pods else 0, 1),
            },
            "namespaces": namespace_stats,
        }
