import { useState, useEffect, useCallback, useRef } from 'react'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell, Legend, BarChart, Bar,
} from 'recharts'
import {
  Activity, Box, Layers, Network, Server, RefreshCw,
  CheckCircle2, Clock, AlertTriangle, TerminalSquare,
  GitBranch, Zap, Bot, Radio, RotateCcw, Eye, FileText, Bell,
} from 'lucide-react'
import * as api from './api.js'
import { THEMES, applyTheme, getStoredTheme } from './themes.js'
import AIAgent from './AIAgent.jsx'
import PodModal from './PodModal.jsx'

// ─── constants ────────────────────────────────────────────────────────────────

const STATUS_COLOR = {
  Running: '#00e5a0', Pending: '#f59e0b',
  Failed: '#ef4444', CrashLoopBackOff: '#ef4444',
  Succeeded: '#3b82f6', Unknown: '#64748b',
}
const TABS = ['Pods', 'Deployments', 'Services', 'Events']
const BAD_STATUSES = ['Failed', 'CrashLoopBackOff', 'Pending']

// ─── small helpers ────────────────────────────────────────────────────────────

function StatusDot({ status, size = 8 }) {
  const color = STATUS_COLOR[status] ?? '#64748b'
  return <span style={{ display: 'inline-block', width: size, height: size, borderRadius: '50%', background: color, boxShadow: `0 0 6px ${color}88`, flexShrink: 0 }} />
}

function Pill({ label, color }) {
  return <span style={{ display: 'inline-flex', alignItems: 'center', padding: '1px 8px', borderRadius: 2, border: `1px solid ${color}40`, background: `${color}14`, color, fontSize: 11 }}>{label}</span>
}

function Spinner({ size = 16 }) {
  return <div style={{ width: size, height: size, border: `2px solid var(--border)`, borderTop: `2px solid var(--accent)`, borderRadius: '50%', animation: 'spin 0.8s linear infinite', display: 'inline-block' }} />
}

function ChartTip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return (
    <div style={{ background: 'var(--bg-panel)', border: '1px solid var(--border)', padding: '8px 12px', borderRadius: 4, fontFamily: 'var(--font-mono)', fontSize: 11 }}>
      <div style={{ color: 'var(--text-dim)', marginBottom: 4 }}>{label}</div>
      {payload.map(p => (
        <div key={p.name} style={{ color: p.color, display: 'flex', gap: 8, justifyContent: 'space-between' }}>
          <span>{p.name}</span><span style={{ fontWeight: 700 }}>{p.value}</span>
        </div>
      ))}
    </div>
  )
}

// ─── stat card ────────────────────────────────────────────────────────────────

function StatCard({ icon: Icon, label, value, sub, accent }) {
  const c = accent || 'var(--accent)'
  return (
    <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 8, animation: 'fadeIn 0.4s ease both', position: 'relative', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, background: `linear-gradient(90deg, transparent, ${c}88, transparent)` }} />
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ color: 'var(--text-dim)', fontSize: 11, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{label}</span>
        <Icon size={14} color={c} />
      </div>
      <div style={{ fontSize: 32, fontWeight: 700, fontFamily: 'var(--font-ui)', color: c, lineHeight: 1 }}>{value ?? '—'}</div>
      {sub && <span style={{ color: 'var(--text-dim)', fontSize: 11 }}>{sub}</span>}
    </div>
  )
}

function Panel({ title, icon: Icon, accent, children, style = {}, action }) {
  const c = accent || 'var(--accent)'
  return (
    <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', display: 'flex', flexDirection: 'column', animation: 'fadeIn 0.4s ease both', ...style }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', borderBottom: '1px solid var(--border)', background: 'var(--bg-panel)', borderRadius: 'var(--radius) var(--radius) 0 0' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {Icon && <Icon size={14} color={c} />}
          <span style={{ fontFamily: 'var(--font-ui)', fontWeight: 600, fontSize: 13, color: 'var(--text)' }}>{title}</span>
        </div>
        {action}
      </div>
      <div style={{ flex: 1, overflow: 'hidden' }}>{children}</div>
    </div>
  )
}

// ─── namespace card ───────────────────────────────────────────────────────────

function NamespaceCard({ ns, active, onClick }) {
  const hp = ns.pod_count > 0 ? Math.round(ns.running / ns.pod_count * 100) : 0
  const c  = hp >= 80 ? 'var(--green)' : hp >= 50 ? 'var(--amber)' : 'var(--red)'
  return (
    <div onClick={onClick}
      style={{ background: active ? 'var(--bg-hover)' : 'var(--bg-card)', border: `1px solid ${active ? c : 'var(--border)'}`, borderRadius: 'var(--radius)', padding: 16, cursor: 'pointer', transition: 'all 0.15s', position: 'relative', overflow: 'hidden', animation: 'fadeIn 0.4s ease both' }}
      onMouseEnter={e => { if (!active) e.currentTarget.style.borderColor = 'var(--accent)' }}
      onMouseLeave={e => { if (!active) e.currentTarget.style.borderColor = 'var(--border)' }}
    >
      <div style={{ position: 'absolute', bottom: 0, left: 0, height: 3, width: `${hp}%`, background: `linear-gradient(90deg, ${c}60, ${c})`, transition: 'width 0.5s' }} />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
        <span style={{ fontFamily: 'var(--font-ui)', fontWeight: 700, fontSize: 14 }}>{ns.namespace}</span>
        <span style={{ fontSize: 11, color: c, background: `${c}18`, border: `1px solid ${c}30`, padding: '1px 6px', borderRadius: 2 }}>{hp}%</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 16px' }}>
        {[
          { label: 'Pods', value: ns.pod_count, color: 'var(--text)' },
          { label: 'Running', value: ns.running, color: 'var(--green)' },
          { label: 'Pending', value: ns.pending, color: 'var(--amber)' },
          { label: 'Failed', value: ns.failed, color: 'var(--red)' },
          { label: 'Deploys', value: ns.deployment_count, color: 'var(--blue)' },
          { label: 'Services', value: ns.service_count, color: 'var(--purple)' },
        ].map(item => (
          <div key={item.label} style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--text-dim)', fontSize: 11 }}>{item.label}</span>
            <span style={{ color: item.color, fontWeight: 600, fontSize: 12 }}>{item.value}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

// ─── tables ───────────────────────────────────────────────────────────────────

const TH = { padding: '8px 12px', textAlign: 'left', color: 'var(--text-dim)', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 500 }
const trHover = { onMouseEnter: e => e.currentTarget.style.background = 'var(--bg-hover)', onMouseLeave: e => e.currentTarget.style.background = 'transparent' }

function ActionBtn({ icon: Icon, title, onClick, color }) {
  return (
    <button title={title} onClick={onClick}
      style={{ background: 'transparent', border: `1px solid ${color}30`, color, borderRadius: 3, width: 26, height: 22, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.15s' }}
      onMouseEnter={e => e.currentTarget.style.background = `${color}20`}
      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
    >
      <Icon size={11} />
    </button>
  )
}

function PodTable({ pods, onAction }) {
  if (!pods?.length) return <Empty msg="No pods found" />
  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ borderBottom: '1px solid var(--border)' }}>
            {['Name', 'Status', 'Ready', 'Restarts', 'Node', 'IP', 'Actions'].map(h => <th key={h} style={TH}>{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {pods.map((pod, i) => (
            <tr key={i} style={{ borderBottom: '1px solid var(--border)', transition: 'background 0.1s' }} {...trHover}>
              <td style={{ padding: '8px 12px', color: 'var(--text)', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{pod.name}</td>
              <td style={{ padding: '8px 12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <StatusDot status={pod.status} />
                  <span style={{ color: STATUS_COLOR[pod.status] ?? '#64748b', fontSize: 12 }}>{pod.status}</span>
                </div>
              </td>
              <td style={{ padding: '8px 12px', color: 'var(--text-mid)' }}>{pod.ready}</td>
              <td style={{ padding: '8px 12px' }}>
                <span style={{ color: pod.restarts > 3 ? 'var(--red)' : pod.restarts > 0 ? 'var(--amber)' : 'var(--text-mid)' }}>{pod.restarts}</span>
              </td>
              <td style={{ padding: '8px 12px', color: 'var(--text-dim)', fontSize: 11 }}>{pod.node || '—'}</td>
              <td style={{ padding: '8px 12px', color: 'var(--text-dim)', fontSize: 11 }}>{pod.ip || '—'}</td>
              <td style={{ padding: '8px 12px' }}>
                <div style={{ display: 'flex', gap: 4 }}>
                  <ActionBtn icon={FileText}  title="View Logs"    onClick={() => onAction(pod, 'logs')}     color="var(--blue)" />
                  <ActionBtn icon={Eye}       title="Describe Pod" onClick={() => onAction(pod, 'describe')} color="var(--cyan)" />
                  {BAD_STATUSES.includes(pod.status) && (
                    <ActionBtn icon={RotateCcw} title="Restart Pod" onClick={() => onAction(pod, 'restart')} color="var(--red)" />
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function DeploymentTable({ deployments }) {
  if (!deployments?.length) return <Empty msg="No deployments" />
  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ borderBottom: '1px solid var(--border)' }}>
            {['Name', 'Ready', 'Up-to-date', 'Available', 'Health'].map(h => <th key={h} style={TH}>{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {deployments.map((d, i) => {
            const [r, t] = (d.ready || '0/0').split('/')
            const pct = t > 0 ? Math.round(r / t * 100) : 0
            const healthy = r === t && parseInt(t) > 0
            return (
              <tr key={i} style={{ borderBottom: '1px solid var(--border)' }} {...trHover}>
                <td style={{ padding: '8px 12px', color: 'var(--text)' }}>{d.name}</td>
                <td style={{ padding: '8px 12px' }}><span style={{ color: healthy ? 'var(--green)' : 'var(--red)' }}>{d.ready}</span></td>
                <td style={{ padding: '8px 12px', color: 'var(--text-mid)' }}>{d.up_to_date}</td>
                <td style={{ padding: '8px 12px', color: 'var(--text-mid)' }}>{d.available}</td>
                <td style={{ padding: '8px 12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ flex: 1, height: 4, background: 'var(--border)', borderRadius: 2, minWidth: 60 }}>
                      <div style={{ height: '100%', width: `${pct}%`, background: healthy ? 'var(--green)' : 'var(--amber)', borderRadius: 2, transition: 'width 0.5s' }} />
                    </div>
                    <span style={{ fontSize: 10, color: 'var(--text-dim)', minWidth: 28 }}>{pct}%</span>
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function ServiceTable({ services }) {
  if (!services?.length) return <Empty msg="No services" />
  const tc = { LoadBalancer: 'var(--green)', NodePort: 'var(--blue)', ClusterIP: 'var(--text-dim)' }
  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ borderBottom: '1px solid var(--border)' }}>
            {['Name', 'Type', 'Cluster IP', 'Ports'].map(h => <th key={h} style={TH}>{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {services.map((s, i) => (
            <tr key={i} style={{ borderBottom: '1px solid var(--border)' }} {...trHover}>
              <td style={{ padding: '8px 12px', color: 'var(--text)' }}>{s.name}</td>
              <td style={{ padding: '8px 12px' }}><Pill label={s.type} color={tc[s.type] ?? 'var(--text-dim)'} /></td>
              <td style={{ padding: '8px 12px', color: 'var(--text-dim)', fontSize: 11 }}>{s.cluster_ip}</td>
              <td style={{ padding: '8px 12px', color: 'var(--text-mid)', fontSize: 11 }}>{s.ports}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function EventsTable({ events }) {
  if (!events?.length) return <Empty msg="No events" />
  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ borderBottom: '1px solid var(--border)' }}>
            {['Namespace', 'Type', 'Reason', 'Object', 'Message', 'Age'].map(h => <th key={h} style={TH}>{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {events.map((e, i) => (
            <tr key={i} style={{ borderBottom: '1px solid var(--border)' }} {...trHover}>
              <td style={{ padding: '8px 12px', color: 'var(--text-dim)', fontSize: 11 }}>{e.namespace}</td>
              <td style={{ padding: '8px 12px' }}><Pill label={e.type} color={e.type === 'Warning' ? 'var(--amber)' : 'var(--green)'} /></td>
              <td style={{ padding: '8px 12px', color: 'var(--text-mid)', fontSize: 11 }}>{e.reason}</td>
              <td style={{ padding: '8px 12px', color: 'var(--text-dim)', fontSize: 11 }}>{e.object}</td>
              <td style={{ padding: '8px 12px', color: 'var(--text)', fontSize: 11, maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.message}</td>
              <td style={{ padding: '8px 12px', color: 'var(--text-dim)', fontSize: 11 }}>{e.age}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Empty({ msg }) {
  return <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-dim)' }}>{msg}</div>
}

// ─── theme picker ─────────────────────────────────────────────────────────────

function ThemePicker({ current, onChange }) {
  const [open, setOpen] = useState(false)
  return (
    <div style={{ position: 'relative' }}>
      <button onClick={() => setOpen(!open)} style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-mid)', borderRadius: 4, padding: '4px 10px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, fontFamily: 'var(--font-mono)', fontSize: 11 }}>
        {THEMES[current]?.icon} {THEMES[current]?.name}
      </button>
      {open && (
        <div style={{ position: 'absolute', top: 'calc(100% + 6px)', right: 0, background: 'var(--bg-panel)', border: '1px solid var(--border-hi)', borderRadius: 6, padding: 6, zIndex: 200, minWidth: 130, boxShadow: 'var(--shadow)', animation: 'slideUp 0.15s ease' }}>
          {Object.entries(THEMES).map(([key, t]) => (
            <button key={key} onClick={() => { onChange(key); setOpen(false) }}
              style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', background: current === key ? 'var(--bg-hover)' : 'transparent', border: 'none', color: current === key ? 'var(--accent)' : 'var(--text-mid)', padding: '7px 10px', borderRadius: 4, cursor: 'pointer', fontFamily: 'var(--font-mono)', fontSize: 12, textAlign: 'left' }}>
              <span>{t.icon}</span><span>{t.name}</span>
              {current === key && <CheckCircle2 size={11} style={{ marginLeft: 'auto' }} />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── live clock ───────────────────────────────────────────────────────────────

function LiveClock() {
  const [now, setNow] = useState(new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(t)
  }, [])
  const pad = n => String(n).padStart(2, '0')
  return (
    <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
      <span style={{ color: 'var(--text-dim)', fontSize: 10 }}>{now.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
      <span style={{ color: 'var(--accent)', letterSpacing: '0.08em', fontWeight: 600, animation: 'glow-pulse 2s infinite' }}>
        {pad(now.getHours())}:{pad(now.getMinutes())}:{pad(now.getSeconds())}
      </span>
    </div>
  )
}

// ─── health ring ──────────────────────────────────────────────────────────────

function HealthRing({ pct }) {
  const r = 28, circ = 2 * Math.PI * r
  const dash = (pct / 100) * circ
  const color = pct >= 80 ? 'var(--green)' : pct >= 50 ? 'var(--amber)' : 'var(--red)'
  return (
    <div style={{ position: 'relative', width: 72, height: 72, flexShrink: 0 }}>
      <svg width={72} height={72} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={36} cy={36} r={r} fill="none" stroke="var(--border)" strokeWidth={5} />
        <circle cx={36} cy={36} r={r} fill="none" stroke={color} strokeWidth={5}
          strokeDasharray={`${dash} ${circ}`} strokeLinecap="round"
          style={{ transition: 'stroke-dasharray 1s ease', filter: `drop-shadow(0 0 4px ${color})` }}
        />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <span style={{ fontSize: 14, fontWeight: 700, color, lineHeight: 1 }}>{pct}%</span>
        <span style={{ fontSize: 8, color: 'var(--text-dim)' }}>health</span>
      </div>
    </div>
  )
}

// ─── failed pods quick-action banner ─────────────────────────────────────────

function FailedBanner({ pods, allPods, onOpenPod, onAskAI }) {
  const [restarting, setRestarting] = useState({})
  const [restarted,  setRestarted]  = useState({})

  const failedPods = allPods.filter(p => BAD_STATUSES.includes(p.status))
  if (!failedPods.length) return null

  const handleRestart = async (pod, ns) => {
    setRestarting(r => ({ ...r, [pod.name]: true }))
    try {
      await api.restartPod(ns, pod.name)
      setRestarted(r => ({ ...r, [pod.name]: true }))
    } catch (e) {
      alert(`Restart failed: ${e.message}`)
    } finally {
      setRestarting(r => ({ ...r, [pod.name]: false }))
    }
  }

  return (
    <div style={{ background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: 'var(--radius)', padding: '12px 16px', animation: 'fadeIn 0.3s' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <AlertTriangle size={14} color="var(--red)" />
          <span style={{ color: 'var(--red)', fontSize: 13, fontWeight: 700 }}>
            {failedPods.length} pod{failedPods.length > 1 ? 's' : ''} need attention
          </span>
        </div>
        <button onClick={onAskAI} style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.3)', color: 'var(--red)', padding: '4px 12px', borderRadius: 3, cursor: 'pointer', fontSize: 11, fontWeight: 600 }}>
          🤖 Ask AI to diagnose
        </button>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {failedPods.map(pod => (
          <div key={pod.name} style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 4, padding: '8px 12px' }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: STATUS_COLOR[pod.status] ?? '#ef4444', flexShrink: 0 }} />
            <span style={{ flex: 1, fontSize: 12, color: 'var(--text)', fontFamily: 'var(--font-mono)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{pod.name}</span>
            <span style={{ color: STATUS_COLOR[pod.status] ?? '#ef4444', fontSize: 11, minWidth: 120 }}>{pod.status}</span>
            <span style={{ color: 'var(--text-dim)', fontSize: 11, minWidth: 60 }}>restarts: {pod.restarts}</span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button onClick={() => onOpenPod(pod, 'logs')} style={{ background: 'transparent', border: '1px solid var(--blue)30', color: 'var(--blue)', borderRadius: 3, padding: '3px 8px', cursor: 'pointer', fontSize: 11, display: 'flex', alignItems: 'center', gap: 4 }}>
                <FileText size={10} /> Logs
              </button>
              <button
                onClick={() => handleRestart(pod, pod.namespace || 'default')}
                disabled={restarting[pod.name] || restarted[pod.name]}
                style={{
                  background: restarted[pod.name] ? 'var(--green)' : 'var(--red)',
                  border: 'none', color: restarted[pod.name] ? '#000' : '#fff',
                  borderRadius: 3, padding: '3px 10px', cursor: restarting[pod.name] || restarted[pod.name] ? 'not-allowed' : 'pointer',
                  fontSize: 11, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4,
                  transition: 'all 0.2s',
                }}>
                {restarting[pod.name]
                  ? <><Spinner size={10} /> Restarting...</>
                  : restarted[pod.name]
                    ? <><CheckCircle2 size={10} /> Restarted!</>
                    : <><RotateCcw size={10} /> Restart</>
                }
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ─── main app ─────────────────────────────────────────────────────────────────

export default function App() {
  const [summary,     setSummary]     = useState(null)
  const [history,     setHistory]     = useState([])
  const [pods,        setPods]        = useState([])
  const [deployments, setDeployments] = useState([])
  const [services,    setServices]    = useState([])
  const [events,      setEvents]      = useState([])
  const [activeNs,    setActiveNs]    = useState(null)
  const [activeTab,   setActiveTab]   = useState('Pods')
  const [loading,     setLoading]     = useState(true)
  const [refreshing,  setRefreshing]  = useState(false)
  const [lastUpdate,  setLastUpdate]  = useState(null)
  const [theme,       setTheme]       = useState(getStoredTheme)
  const [showAI,      setShowAI]      = useState(false)
  const [podModal,    setPodModal]    = useState(null)
  const intervalRef = useRef(null)

  useEffect(() => { applyTheme(theme) }, [theme])
  const handleTheme = t => { setTheme(t); applyTheme(t) }

  const loadAll = useCallback(async (ns) => {
    try {
      const [sum, hist, podList, depList, svcList, evList] = await Promise.all([
        api.fetchClusterSummary(),
        api.fetchHistory(ns),
        api.fetchPods(ns),
        api.fetchDeployments(ns),
        api.fetchServices(ns),
        api.fetchEvents(ns),
      ])
      setSummary(sum); setHistory(hist); setPods(podList)
      setDeployments(depList); setServices(svcList); setEvents(evList)
      setLastUpdate(new Date())
    } catch (err) {
      console.error('Fetch error', err)
    } finally {
      setLoading(false); setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    loadAll(activeNs)
    clearInterval(intervalRef.current)
    intervalRef.current = setInterval(() => loadAll(activeNs), 30000)
    return () => clearInterval(intervalRef.current)
  }, [activeNs, loadAll])

  const handlePodAction = (pod, action) => {
    // Find namespace for this pod
    const ns = pod.namespace || activeNs || 'default'
    setPodModal({ pod: { ...pod, namespace: ns }, namespace: ns, defaultTab: action })
  }

  const cluster = summary?.cluster
  const nsList  = summary?.namespaces ?? []

  // Enrich pods with namespace info for the banner
  const allPodsWithNs = pods.map(p => ({
    ...p,
    namespace: p.namespace || activeNs || 'default',
  }))

  const chartData = history.map(h => ({
    time: new Date(h.timestamp).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    Running: h.running_pods, Pending: h.pending_pods, Failed: h.failed_pods,
  }))

  const barData = nsList.map(n => ({
    name: n.namespace.length > 8 ? n.namespace.slice(0, 8) + '…' : n.namespace,
    Running: n.running, Pending: n.pending, Failed: n.failed,
  }))

  const pieData = cluster ? [
    { name: 'Running', value: cluster.running_pods, color: '#00e5a0' },
    { name: 'Pending', value: cluster.pending_pods, color: '#f59e0b' },
    { name: 'Failed',  value: cluster.failed_pods,  color: '#ef4444' },
  ].filter(d => d.value > 0) : []

  const warningCount = events.filter(e => e.type === 'Warning').length

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>

      {/* Header */}
      <header style={{ borderBottom: '1px solid var(--border)', background: 'var(--bg-panel)', padding: '0 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 56, flexShrink: 0, position: 'sticky', top: 0, zIndex: 100 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ width: 30, height: 30, background: 'linear-gradient(135deg, var(--accent), var(--accent2))', borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Layers size={15} color="#000" strokeWidth={2.5} />
            </div>
            <span style={{ fontFamily: 'var(--font-ui)', fontWeight: 800, fontSize: 17, letterSpacing: '-0.01em' }}>
              K8s<span style={{ color: 'var(--accent)' }}>Command</span>
            </span>
          </div>
          <span style={{ color: 'var(--border-hi)', fontSize: 18 }}>|</span>
          <span style={{ color: 'var(--text-dim)', fontSize: 10, letterSpacing: '0.06em' }}>CLUSTER MONITOR v2</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <LiveClock />
          <div style={{ width: 1, height: 20, background: 'var(--border)' }} />
          {warningCount > 0 && (
            <button onClick={() => setActiveTab('Events')} style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)', color: 'var(--amber)', borderRadius: 4, padding: '3px 8px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5, fontSize: 11 }}>
              <Bell size={11} /> {warningCount} warnings
            </button>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <div style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--accent)', animation: 'pulse-accent 2s infinite' }} />
            <span style={{ color: 'var(--accent)', fontSize: 10, letterSpacing: '0.06em' }}>LIVE</span>
          </div>
          <button onClick={() => setShowAI(true)} style={{ background: 'linear-gradient(135deg,var(--accent)22,var(--accent2)22)', border: '1px solid var(--accent)40', color: 'var(--accent)', borderRadius: 4, padding: '5px 12px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, fontFamily: 'var(--font-mono)', fontSize: 11 }}>
            <Bot size={13} /> K8s-GPT
          </button>
          <ThemePicker current={theme} onChange={handleTheme} />
          <button onClick={() => { setRefreshing(true); loadAll(activeNs) }} disabled={refreshing} style={{ background: 'transparent', border: '1px solid var(--border)', color: 'var(--text-mid)', borderRadius: 4, padding: '4px 10px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, fontFamily: 'var(--font-mono)', fontSize: 11 }}>
            {refreshing ? <Spinner size={12} /> : <RefreshCw size={12} />} Refresh
          </button>
        </div>
      </header>

      <main style={{ flex: 1, padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        {loading ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 300, gap: 12 }}>
            <Spinner /><span style={{ color: 'var(--text-dim)' }}>Connecting to cluster...</span>
          </div>
        ) : (
          <>
            {/* Failed pods banner with inline restart */}
            <FailedBanner
              allPods={allPodsWithNs}
              onOpenPod={handlePodAction}
              onAskAI={() => setShowAI(true)}
            />

            {/* Stat cards + health ring */}
            <div style={{ display: 'grid', gridTemplateColumns: '72px 1fr', gap: 16, alignItems: 'start' }}>
              <HealthRing pct={cluster?.health_pct ?? 0} />
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(148px, 1fr))', gap: 12 }}>
                <StatCard icon={Box}           label="Namespaces"  value={cluster?.namespace_count}  accent="var(--purple)" sub="active" />
                <StatCard icon={Server}        label="Total Pods"  value={cluster?.total_pods}        accent="var(--blue)"   sub="all namespaces" />
                <StatCard icon={CheckCircle2}  label="Running"     value={cluster?.running_pods}      accent="var(--green)"  sub={`${cluster?.health_pct}% healthy`} />
                <StatCard icon={Clock}         label="Pending"     value={cluster?.pending_pods}      accent="var(--amber)"  sub="scheduling" />
                <StatCard icon={AlertTriangle} label="Failed"      value={cluster?.failed_pods}       accent="var(--red)"    sub="need fix" />
                <StatCard icon={GitBranch}     label="Deployments" value={nsList.reduce((s, n) => s + n.deployment_count, 0)} accent="var(--cyan)" sub="workloads" />
                <StatCard icon={Network}       label="Services"    value={nsList.reduce((s, n) => s + n.service_count, 0)}    accent="var(--amber)" sub="endpoints" />
              </div>
            </div>

            {/* Charts */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 260px', gap: 12 }}>
              <Panel title="Pod History" icon={Activity} accent="var(--blue)">
                <div style={{ padding: '12px 8px 8px', height: 180 }}>
                  {chartData.length === 0 ? (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--text-dim)', fontSize: 12 }}>
                      Collecting — snapshots every 60s
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chartData} margin={{ top: 4, right: 12, bottom: 4, left: 0 }}>
                        <defs>
                          {[['Running', '#00e5a0'], ['Pending', '#f59e0b'], ['Failed', '#ef4444']].map(([k, c]) => (
                            <linearGradient key={k} id={`g-${k}`} x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor={c} stopOpacity={0.3} />
                              <stop offset="100%" stopColor={c} stopOpacity={0} />
                            </linearGradient>
                          ))}
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                        <XAxis dataKey="time" tick={{ fill: 'var(--text-dim)', fontSize: 9 }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
                        <YAxis tick={{ fill: 'var(--text-dim)', fontSize: 9 }} tickLine={false} axisLine={false} width={24} />
                        <Tooltip content={<ChartTip />} />
                        <Area type="monotone" dataKey="Running" stroke="#00e5a0" strokeWidth={1.5} fill="url(#g-Running)" />
                        <Area type="monotone" dataKey="Pending" stroke="#f59e0b" strokeWidth={1.5} fill="url(#g-Pending)" />
                        <Area type="monotone" dataKey="Failed"  stroke="#ef4444" strokeWidth={1.5} fill="url(#g-Failed)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </Panel>

              <Panel title="Pods by Namespace" icon={Zap} accent="var(--purple)">
                <div style={{ padding: '12px 8px 8px', height: 180 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={barData} margin={{ top: 4, right: 8, bottom: 4, left: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                      <XAxis dataKey="name" tick={{ fill: 'var(--text-dim)', fontSize: 9 }} tickLine={false} axisLine={false} />
                      <YAxis tick={{ fill: 'var(--text-dim)', fontSize: 9 }} tickLine={false} axisLine={false} width={20} />
                      <Tooltip content={<ChartTip />} />
                      <Bar dataKey="Running" stackId="a" fill="#00e5a0" />
                      <Bar dataKey="Pending" stackId="a" fill="#f59e0b" />
                      <Bar dataKey="Failed"  stackId="a" fill="#ef4444" radius={[2, 2, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Panel>

              <Panel title="Distribution" icon={Radio} accent="var(--cyan)">
                <div style={{ padding: 8, height: 180 }}>
                  {pieData.length === 0 ? (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--text-dim)', fontSize: 12 }}>No data</div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={pieData} cx="50%" cy="45%" innerRadius={42} outerRadius={62} paddingAngle={3} dataKey="value">
                          {pieData.map((d, i) => <Cell key={i} fill={d.color} stroke="transparent" />)}
                        </Pie>
                        <Tooltip content={<ChartTip />} />
                        <Legend iconType="circle" iconSize={7} formatter={v => <span style={{ color: 'var(--text-mid)', fontSize: 10 }}>{v}</span>} />
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </Panel>
            </div>

            {/* Namespace grid */}
            <Panel title="Namespaces" icon={Box} accent="var(--purple)"
              action={activeNs && (
                <button onClick={() => setActiveNs(null)} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', fontSize: 11 }}>✕ clear</button>
              )}
            >
              <div style={{ padding: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 12 }}>
                {nsList.map(ns => (
                  <NamespaceCard key={ns.namespace} ns={ns} active={activeNs === ns.namespace}
                    onClick={() => setActiveNs(activeNs === ns.namespace ? null : ns.namespace)} />
                ))}
              </div>
            </Panel>

            {/* Detail tables */}
            <Panel
              title={activeNs ? `${activeNs} — Details` : 'Cluster — Details'}
              icon={TerminalSquare} accent="var(--cyan)"
              action={
                <div style={{ display: 'flex', gap: 4 }}>
                  {TABS.map(tab => (
                    <button key={tab} onClick={() => setActiveTab(tab)} style={{ background: activeTab === tab ? 'color-mix(in srgb, var(--cyan) 15%, transparent)' : 'transparent', border: activeTab === tab ? '1px solid color-mix(in srgb, var(--cyan) 40%, transparent)' : '1px solid transparent', color: activeTab === tab ? 'var(--cyan)' : 'var(--text-dim)', padding: '3px 10px', borderRadius: 2, cursor: 'pointer', fontFamily: 'var(--font-mono)', fontSize: 11, display: 'flex', alignItems: 'center', gap: 5 }}>
                      {tab}
                      {tab === 'Events' && warningCount > 0 && (
                        <span style={{ background: 'var(--amber)', color: '#000', borderRadius: 8, padding: '0 5px', fontSize: 9, fontWeight: 700 }}>{warningCount}</span>
                      )}
                    </button>
                  ))}
                </div>
              }
            >
              <div style={{ maxHeight: 380, overflowY: 'auto' }}>
                {activeTab === 'Pods'        && <PodTable pods={pods} onAction={handlePodAction} />}
                {activeTab === 'Deployments' && <DeploymentTable deployments={deployments} />}
                {activeTab === 'Services'    && <ServiceTable services={services} />}
                {activeTab === 'Events'      && <EventsTable events={events} />}
              </div>
            </Panel>
          </>
        )}
      </main>

      <footer style={{ borderTop: '1px solid var(--border)', background: 'var(--bg-panel)', padding: '8px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
        <span style={{ color: 'var(--text-dim)', fontSize: 11 }}>K8s Command Center v2 · auto-refresh 30s</span>
        <span style={{ color: 'var(--text-dim)', fontSize: 11 }}>{activeNs ? `ns/${activeNs}` : 'all namespaces'} · {lastUpdate?.toLocaleTimeString('en-IN')}</span>
      </footer>

      {showAI   && <AIAgent    onClose={() => setShowAI(false)}   clusterData={summary} />}
      {podModal && <PodModal   pod={podModal.pod} namespace={podModal.namespace} onClose={() => setPodModal(null)} />}
    </div>
  )
}
