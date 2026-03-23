import axios from 'axios'

const api = axios.create({ baseURL: '/api', timeout: 10000 })

export const fetchClusterSummary = () => api.get('/cluster/summary').then(r => r.data)
export const fetchNamespaces     = () => api.get('/namespaces').then(r => r.data)
export const fetchPods           = (ns) => api.get('/pods', { params: ns ? { namespace: ns } : {} }).then(r => r.data)
export const fetchDeployments    = (ns) => api.get('/deployments', { params: ns ? { namespace: ns } : {} }).then(r => r.data)
export const fetchServices       = (ns) => api.get('/services', { params: ns ? { namespace: ns } : {} }).then(r => r.data)
export const fetchHistory        = (ns, limit = 40) => api.get('/history', { params: { ...(ns ? { namespace: ns } : {}), limit } }).then(r => r.data)
export const fetchEvents         = (ns) => api.get('/events', { params: ns ? { namespace: ns } : {} }).then(r => r.data)
export const forceSnapshot       = () => api.post('/snapshot').then(r => r.data)
export const restartPod          = (ns, name) => api.post(`/pods/${ns}/${name}/restart`).then(r => r.data)
export const getPodLogs          = (ns, name, lines = 50) => api.get(`/pods/${ns}/${name}/logs`, { params: { lines } }).then(r => r.data)
export const describePod         = (ns, name) => api.get(`/pods/${ns}/${name}/describe`).then(r => r.data)
