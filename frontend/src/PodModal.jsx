import { useState, useEffect } from 'react'
import { X, RefreshCw, FileText, Info, RotateCcw, AlertTriangle, CheckCircle2, Clock, Zap } from 'lucide-react'
import * as api from './api.js'

const STATUS_COLOR = {
  Running: '#00e5a0', Pending: '#f59e0b',
  Failed: '#ef4444', CrashLoopBackOff: '#ef4444',
  Succeeded: '#3b82f6', Unknown: '#64748b',
}

const FIX_GUIDE = {
  CrashLoopBackOff: {
    color: '#ef4444',
    steps: [
      '① Check logs below — find the ERROR or FATAL line',
      '② Common cause: missing env variable or DB connection failed',
      '③ Fix the config, then click Restart Pod below',
      '④ kubectl logs <pod> -n <namespace> --previous',
    ]
  },
  Failed: {
    color: '#ef4444',
    steps: [
      '① Check logs — look for the exact error and exit code',
      '② Common cause: script error, migration failed, job timed out',
      '③ Fix the root cause, then click Restart Pod below',
      '④ kubectl describe pod <pod> -n <namespace>',
    ]
  },
  Pending: {
    color: '#f59e0b',
    steps: [
      '① Pod is waiting for a node — not enough resources',
      '② kubectl describe pod <pod> -n <namespace> → check Events',
      '③ kubectl get nodes → check node status',
      '④ Lower CPU/memory requests in your Deployment YAML',
    ]
  },
}

function colorLog(line) {
  if (line.includes('ERROR') || line.includes('error') || line.includes('Error'))
    return <span style={{ color: '#ff4444' }}>{line}</span>
  if (line.includes('WARN') || line.includes('warning') || line.includes('Warning'))
    return <span style={{ color: '#ffaa00' }}>{line}</span>
  if (line.includes('FATAL') || line.includes('fatal') || line.includes('exit code'))
    return <span style={{ color: '#ff0055', fontWeight: 'bold' }}>{line}</span>
  if (line.includes('INFO') || line.includes('info'))
    return <span style={{ color: '#00e5a0' }}>{line}</span>
  return <span style={{ color: '#94a3b8' }}>{line}</span>
}

export default function PodModal({ pod, namespace, onClose }) {
  const [tab,         setTab]         = useState('logs')
  const [logs,        setLogs]        = useState('')
  const [describe,    setDescribe]    = useState(null)
  const [loading,     setLoading]     = useState(false)
  const [restarting,  setRestarting]  = useState(false)
  const [restarted,   setRestarted]   = useState(false)
  const [toastMsg,    setToastMsg]    = useState(null)

  const showToast = (msg, ok = true) => {
    setToastMsg({ msg, ok })
    setTimeout(() => setToastMsg(null), 4000)
  }

  useEffect(() => { loadLogs() }, [])

  const loadLogs = async () => {
    setLoading(true)
    try {
      const res = await api.getPodLogs(namespace, pod.name)
      setLogs(res.logs || 'No logs available.')
    } catch { setLogs('⚠ Failed to fetch logs from backend.') }
    finally { setLoading(false) }
  }

  const loadDescribe = async () => {
    if (describe) return
    setLoading(true)
    try {
      const res = await api.describePod(namespace, pod.name)
      setDescribe(res)
    } catch { setDescribe({ error: 'Failed to fetch pod details.' }) }
    finally { setLoading(false) }
  }

  const handleRestart = async () => {
    setRestarting(true)
    try {
      await api.restartPod(namespace, pod.name)
      setRestarted(true)
      showToast(`✅ Pod "${pod.name}" restarted! It will be recreated by its Deployment.`, true)
    } catch (e) {
      showToast(`❌ Restart failed: ${e.message}`, false)
    } finally {
      setRestarting(false)
    }
  }

  const guide = FIX_GUIDE[pod.status]
  const isBad = ['Failed', 'CrashLoopBackOff', 'Pending'].includes(pod.status)
  const statusColor = STATUS_COLOR[pod.status] ?? '#64748b'

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal-box" style={{ position: 'relative' }}>

        {/* Header */}
        <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', background: 'var(--bg-card)', borderRadius: '8px 8px 0 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <span style={{ width: 9, height: 9, borderRadius: '50%', background: statusColor, boxShadow: `0 0 8px ${statusColor}` }} />
              <span style={{ fontFamily: 'var(--font-ui)', fontWeight: 700, fontSize: 15 }}>{pod.name}</span>
            </div>
            <div style={{ display: 'flex', gap: 12, fontSize: 11, color: 'var(--text-dim)' }}>
              <span>ns/<b style={{ color: 'var(--text-mid)' }}>{namespace}</b></span>
              <span style={{ color: statusColor, fontWeight: 600 }}>{pod.status}</span>
              <span>restarts: <b style={{ color: pod.restarts > 3 ? 'var(--red)' : 'var(--text-mid)' }}>{pod.restarts}</b></span>
              {pod.node && <span>node: {pod.node}</span>}
              {pod.ip && <span>ip: {pod.ip}</span>}
            </div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}>
            <X size={16} />
          </button>
        </div>

        {/* ── RESTART SECTION — always visible for bad pods ── */}
        {isBad && (
          <div style={{ margin: '12px 16px 0', border: `1px solid ${statusColor}40`, borderRadius: 6, overflow: 'hidden' }}>
            {/* Fix guide */}
            {guide && (
              <div style={{ padding: '10px 14px', background: `${guide.color}08`, borderBottom: `1px solid ${guide.color}20` }}>
                <div style={{ color: guide.color, fontWeight: 700, fontSize: 11, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 5 }}>
                  <AlertTriangle size={12} /> How to fix {pod.status}
                </div>
                {guide.steps.map((s, i) => (
                  <div key={i} style={{ color: 'var(--text-mid)', fontSize: 11, padding: '2px 0', fontFamily: 'var(--font-mono)' }}>{s}</div>
                ))}
              </div>
            )}

            {/* Big restart button */}
            <div style={{ padding: '12px 14px', background: 'var(--bg-hover)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)', marginBottom: 2 }}>
                  {restarted ? '✅ Pod restarted successfully' : '🔄 Restart this pod'}
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>
                  {restarted
                    ? 'Pod deleted — Deployment will recreate it automatically'
                    : 'Deletes the pod — its Deployment will recreate it automatically'}
                </div>
              </div>
              <button
                onClick={handleRestart}
                disabled={restarting || restarted}
                style={{
                  background: restarted ? 'var(--green)' : restarting ? 'var(--border)' : 'var(--red)',
                  border: 'none', color: restarted ? '#000' : '#fff',
                  padding: '10px 20px', borderRadius: 6,
                  cursor: restarting || restarted ? 'not-allowed' : 'pointer',
                  display: 'flex', alignItems: 'center', gap: 8,
                  fontSize: 13, fontWeight: 700, fontFamily: 'var(--font-ui)',
                  minWidth: 140, justifyContent: 'center',
                  boxShadow: restarted ? '0 0 12px var(--green)' : '0 0 12px rgba(239,68,68,0.4)',
                  transition: 'all 0.2s',
                }}
              >
                {restarting ? (
                  <><div style={{ width: 14, height: 14, border: '2px solid #fff', borderTop: '2px solid transparent', borderRadius: '50%', animation: 'spin 0.6s linear infinite' }} /> Restarting...</>
                ) : restarted ? (
                  <><CheckCircle2 size={15} /> Restarted!</>
                ) : (
                  <><RotateCcw size={15} /> Restart Pod</>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Tabs */}
        <div style={{ display: 'flex', borderBottom: '1px solid var(--border)', padding: '0 16px', marginTop: 12 }}>
          {[
            { key: 'logs',     icon: FileText, label: 'Logs'     },
            { key: 'describe', icon: Info,     label: 'Describe' },
          ].map(t => (
            <button key={t.key} onClick={() => { setTab(t.key); if (t.key === 'describe') loadDescribe() }}
              style={{ background: 'none', border: 'none', borderBottom: tab === t.key ? '2px solid var(--accent)' : '2px solid transparent', color: tab === t.key ? 'var(--accent)' : 'var(--text-dim)', padding: '8px 14px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontFamily: 'var(--font-mono)' }}>
              <t.icon size={12} />{t.label}
            </button>
          ))}
          {tab === 'logs' && (
            <button onClick={loadLogs} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: 8, display: 'flex', alignItems: 'center', gap: 4, fontSize: 11 }}>
              <RefreshCw size={11} /> Refresh
            </button>
          )}
        </div>

        {/* Content */}
        {loading ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 180, gap: 10, color: 'var(--text-dim)' }}>
            <div style={{ width: 16, height: 16, border: '2px solid var(--border)', borderTop: '2px solid var(--accent)', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
            Loading...
          </div>
        ) : tab === 'logs' ? (
          <div className="log-viewer" style={{ maxHeight: 260, minHeight: 120 }}>
            {logs.split('\n').map((line, i) => (
              <div key={i}>{colorLog(line)}</div>
            ))}
          </div>
        ) : describe ? (
          <div style={{ padding: 16, overflow: 'auto', maxHeight: 280 }}>
            {describe.error ? (
              <span style={{ color: 'var(--red)' }}>{describe.error}</span>
            ) : (
              <>
                <Section title="Pod Info">
                  <Row label="Name"      value={describe.name} />
                  <Row label="Namespace" value={describe.namespace} />
                  <Row label="Status"    value={describe.status} color={statusColor} />
                  <Row label="Node"      value={describe.node} />
                  <Row label="Pod IP"    value={describe.ip} />
                </Section>
                {(describe.conditions || []).length > 0 && (
                  <Section title="Conditions">
                    {describe.conditions.map((c, i) => (
                      <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '3px 0' }}>
                        {c.status === 'True' ? <CheckCircle2 size={11} color="var(--green)" /> : <Clock size={11} color="var(--amber)" />}
                        <span style={{ color: 'var(--text-mid)', fontSize: 11 }}>{c.type}</span>
                        <span style={{ color: c.status === 'True' ? 'var(--green)' : 'var(--amber)', fontSize: 11 }}>{c.status}</span>
                      </div>
                    ))}
                  </Section>
                )}
                {(describe.containers || []).length > 0 && (
                  <Section title="Containers">
                    {describe.containers.map((c, i) => (
                      <div key={i} style={{ marginBottom: 8 }}>
                        <Row label="Name"     value={c.name} />
                        <Row label="Image"    value={c.image} />
                        <Row label="State"    value={c.state} />
                        <Row label="Restarts" value={c.restarts} color={c.restarts > 3 ? 'var(--red)' : undefined} />
                      </div>
                    ))}
                  </Section>
                )}
                {(describe.events || []).length > 0 && (
                  <Section title="Events">
                    {describe.events.map((e, i) => (
                      <div key={i} style={{ fontSize: 11, color: e.type === 'Warning' ? 'var(--amber)' : 'var(--text-dim)', padding: '2px 0' }}>
                        [{e.type}] {e.reason}: {e.message}
                      </div>
                    ))}
                  </Section>
                )}
              </>
            )}
          </div>
        ) : null}

        {/* Toast */}
        {toastMsg && (
          <div style={{ position: 'absolute', bottom: 16, left: '50%', transform: 'translateX(-50%)', background: toastMsg.ok ? 'var(--green)' : 'var(--red)', color: '#000', padding: '8px 18px', borderRadius: 20, fontSize: 12, fontWeight: 600, animation: 'fadeIn 0.2s', whiteSpace: 'nowrap', zIndex: 10 }}>
            {toastMsg.msg}
          </div>
        )}
      </div>
    </div>
  )
}

function Section({ title, children }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ color: 'var(--accent)', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 6, fontWeight: 700 }}>{title}</div>
      {children}
    </div>
  )
}

function Row({ label, value, color }) {
  return (
    <div style={{ display: 'flex', gap: 8, padding: '2px 0' }}>
      <span style={{ color: 'var(--text-dim)', fontSize: 11, minWidth: 80 }}>{label}:</span>
      <span style={{ color: color || 'var(--text)', fontSize: 11 }}>{value ?? '—'}</span>
    </div>
  )
}
