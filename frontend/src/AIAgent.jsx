import { useState, useRef, useEffect } from 'react'
import { X, Send, Bot, Settings } from 'lucide-react'

const SUGGESTIONS = [
  "Why is my pod in CrashLoopBackOff?",
  "How do I fix a Failed pod?",
  "What does Pending status mean?",
  "How do I restart a pod?",
  "What is ImagePullBackOff?",
  "How do I scale a deployment?",
]

function buildSystemPrompt(clusterData) {
  const cluster = clusterData?.cluster
  const nsList  = clusterData?.namespaces ?? []
  return `You are K8s-GPT, an expert Kubernetes AI assistant inside a live cluster monitoring dashboard.

CURRENT CLUSTER STATE:
- Namespaces: ${cluster?.namespace_count ?? 0}
- Total Pods: ${cluster?.total_pods ?? 0}
- Running: ${cluster?.running_pods ?? 0}
- Pending: ${cluster?.pending_pods ?? 0}
- Failed: ${cluster?.failed_pods ?? 0}
- Cluster Health: ${cluster?.health_pct ?? 0}%

NAMESPACE BREAKDOWN:
${nsList.map(ns => `- ${ns.namespace}: ${ns.pod_count} pods (${ns.running} running, ${ns.pending} pending, ${ns.failed} failed)`).join('\n')}

YOUR ROLE:
- Answer Kubernetes questions clearly and helpfully
- Diagnose pod failures based on the live cluster state
- Suggest specific kubectl commands
- Give actionable steps, not just theory
- Be concise, use bullet points, include commands when helpful`
}

export default function AIAgent({ onClose, clusterData }) {
  const [messages,   setMessages]   = useState([])
  const [input,      setInput]      = useState('')
  const [loading,    setLoading]    = useState(false)
  const [apiKey,     setApiKey]     = useState(() => localStorage.getItem('k8s-api-key') || '')
  const [showSettings, setShowSettings] = useState(false)
  const [apiKeyInput,  setApiKeyInput]  = useState('')
  const bottomRef = useRef(null)
  const inputRef  = useRef(null)

  // Build welcome message based on cluster state
  useEffect(() => {
    const failed  = clusterData?.cluster?.failed_pods ?? 0
    const total   = clusterData?.cluster?.total_pods ?? 0
    const health  = clusterData?.cluster?.health_pct ?? 0
    const welcome = `👋 Hey! I'm **K8s-GPT**, your cluster AI assistant.

Your cluster has **${total} pods** with a health score of **${health}%**.${failed > 0 ? `\n\n⚠️ I see **${failed} failed pods** — ask me about them and I'll help you fix them!` : '\n\n✅ All pods look healthy!'}

${!apiKey ? '🔑 Running in **demo mode** — I can answer common K8s questions. Add your Anthropic API key in ⚙️ Settings for full AI responses.\n\n' : ''}What would you like to know?`
    setMessages([{ role: 'ai', content: welcome }])
  }, [])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  const saveApiKey = () => {
    const key = apiKeyInput.trim()
    localStorage.setItem('k8s-api-key', key)
    setApiKey(key)
    setShowSettings(false)
    setApiKeyInput('')
  }

  const sendMessage = async (text) => {
    const userText = (text || input).trim()
    if (!userText || loading) return
    setInput('')

    const newMessages = [...messages, { role: 'user', content: userText }]
    setMessages(newMessages)
    setLoading(true)
    setMessages(prev => [...prev, { role: 'ai', content: '...', thinking: true }])

    try {
      // Build history excluding thinking messages and welcome
      const history = newMessages
        .filter(m => !m.thinking)
        .map(m => ({ role: m.role === 'ai' ? 'assistant' : 'user', content: m.content }))

      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: history,
          system: buildSystemPrompt(clusterData),
          api_key: apiKey || '',
        }),
      })

      if (!response.ok) throw new Error(`Server error: ${response.status}`)
      const data = await response.json()
      const reply = data.content?.map(c => c.text || '').join('') || 'No response received.'

      setMessages(prev => [
        ...prev.filter(m => !m.thinking),
        { role: 'ai', content: reply }
      ])
    } catch (err) {
      setMessages(prev => [
        ...prev.filter(m => !m.thinking),
        { role: 'ai', content: `❌ Error: ${err.message}\n\nMake sure the backend is running at http://localhost:8000` }
      ])
    } finally {
      setLoading(false)
    }
  }

  const renderContent = (text) => {
    return text
      .replace(/\*\*(.*?)\*\*/g, '<strong style="color:var(--accent)">$1</strong>')
      .replace(/`([^`]+)`/g, '<code style="background:rgba(255,255,255,0.1);padding:1px 6px;border-radius:3px;font-family:monospace;font-size:11px">$1</code>')
      .replace(/```([\s\S]*?)```/g, '<pre style="background:rgba(0,0,0,0.3);padding:10px;border-radius:4px;margin:6px 0;overflow-x:auto;font-size:11px;border-left:3px solid var(--accent)">$1</pre>')
  }

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal-box" style={{ maxWidth: 640 }}>

        {/* Header */}
        <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--bg-card)', borderRadius: '8px 8px 0 0' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 34, height: 34, borderRadius: '50%', background: 'linear-gradient(135deg, var(--accent), var(--accent2))', display: 'flex', alignItems: 'center', justifyContent: 'center', animation: 'pulse-accent 2s infinite' }}>
              <Bot size={17} color="#000" />
            </div>
            <div>
              <div style={{ fontFamily: 'var(--font-ui)', fontWeight: 700, fontSize: 14 }}>K8s-GPT</div>
              <div style={{ fontSize: 10, color: apiKey ? 'var(--green)' : 'var(--amber)', display: 'flex', alignItems: 'center', gap: 4 }}>
                <span style={{ width: 5, height: 5, borderRadius: '50%', background: apiKey ? 'var(--green)' : 'var(--amber)', display: 'inline-block' }} />
                {apiKey ? 'Full AI Mode' : 'Demo Mode'}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button onClick={() => setShowSettings(!showSettings)} title="API Key Settings" style={{ background: showSettings ? 'var(--bg-hover)' : 'none', border: '1px solid var(--border)', color: 'var(--text-dim)', cursor: 'pointer', borderRadius: 4, padding: '4px 8px', display: 'flex', alignItems: 'center', gap: 4, fontSize: 11 }}>
              <Settings size={13} /> API Key
            </button>
            <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: 4 }}>
              <X size={16} />
            </button>
          </div>
        </div>

        {/* API Key settings panel */}
        {showSettings && (
          <div style={{ padding: '12px 16px', background: 'var(--bg-hover)', borderBottom: '1px solid var(--border)', animation: 'fadeIn 0.2s' }}>
            <div style={{ fontSize: 11, color: 'var(--text-dim)', marginBottom: 8 }}>
              Enter your Anthropic API key for full AI responses. Starts with <code style={{ color: 'var(--accent)' }}>sk-ant-</code>
              {apiKey && <span style={{ color: 'var(--green)', marginLeft: 8 }}>✓ Key saved</span>}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                type="password"
                value={apiKeyInput}
                onChange={e => setApiKeyInput(e.target.value)}
                placeholder="sk-ant-api03-..."
                onKeyDown={e => e.key === 'Enter' && saveApiKey()}
                style={{ flex: 1, background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)', borderRadius: 4, padding: '6px 10px', fontFamily: 'var(--font-mono)', fontSize: 12, outline: 'none' }}
              />
              <button onClick={saveApiKey} style={{ background: 'var(--accent)', border: 'none', color: '#000', padding: '6px 14px', borderRadius: 4, cursor: 'pointer', fontSize: 12, fontWeight: 600 }}>
                Save
              </button>
              {apiKey && (
                <button onClick={() => { localStorage.removeItem('k8s-api-key'); setApiKey(''); setShowSettings(false) }} style={{ background: 'var(--red)', border: 'none', color: '#fff', padding: '6px 10px', borderRadius: 4, cursor: 'pointer', fontSize: 12 }}>
                  Clear
                </button>
              )}
            </div>
          </div>
        )}

        {/* Messages */}
        <div className="chat-messages" style={{ minHeight: 260, maxHeight: 360 }}>
          {messages.map((msg, i) => (
            <div key={i} className={msg.role === 'user' ? 'chat-msg-user' : `chat-msg-ai${msg.thinking ? ' thinking' : ''}`}>
              {msg.role === 'user'
                ? msg.content
                : <span dangerouslySetInnerHTML={{ __html: renderContent(msg.content) }} />
              }
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        {/* Suggestions */}
        {messages.length <= 1 && (
          <div style={{ padding: '0 16px 10px', display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {SUGGESTIONS.map(s => (
              <button key={s} onClick={() => sendMessage(s)} style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-mid)', padding: '4px 10px', borderRadius: 12, fontSize: 11, cursor: 'pointer', fontFamily: 'var(--font-mono)', transition: 'all 0.15s' }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--accent)'; e.currentTarget.style.color = 'var(--accent)' }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.color = 'var(--text-mid)' }}
              >
                {s}
              </button>
            ))}
          </div>
        )}

        {/* Input */}
        <div style={{ padding: '12px 16px', borderTop: '1px solid var(--border)', display: 'flex', gap: 8, background: 'var(--bg-card)', borderRadius: '0 0 8px 8px' }}>
          <input
            ref={inputRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage() } }}
            placeholder="Ask about your cluster, pod failures, fixes..."
            style={{ flex: 1, background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)', borderRadius: 6, padding: '8px 12px', fontFamily: 'var(--font-mono)', fontSize: 12, outline: 'none' }}
            onFocus={e => e.target.style.borderColor = 'var(--accent)'}
            onBlur={e => e.target.style.borderColor = 'var(--border)'}
          />
          <button onClick={() => sendMessage()} disabled={loading || !input.trim()} style={{ background: loading ? 'var(--border)' : 'var(--accent)', border: 'none', borderRadius: 6, padding: '8px 14px', cursor: loading ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', gap: 6, color: '#000', fontWeight: 600, fontSize: 12 }}>
            {loading
              ? <div style={{ width: 14, height: 14, border: '2px solid #000', borderTop: '2px solid transparent', borderRadius: '50%', animation: 'spin 0.6s linear infinite' }} />
              : <Send size={14} />
            }
          </button>
        </div>
      </div>
    </div>
  )
}
