export const THEMES = {
  dark: {
    name: 'Dark',
    icon: '🌑',
    vars: {
      '--bg':        '#0a0c0f',
      '--bg-panel':  '#0f1318',
      '--bg-card':   '#141920',
      '--bg-hover':  '#1a2230',
      '--border':    '#1e2a3a',
      '--border-hi': '#2e4060',
      '--accent':    '#00e5a0',
      '--accent2':   '#3b82f6',
      '--text':      '#e2e8f0',
      '--text-dim':  '#64748b',
      '--text-mid':  '#94a3b8',
      '--green':     '#00e5a0',
      '--amber':     '#f59e0b',
      '--red':       '#ef4444',
      '--blue':      '#3b82f6',
      '--cyan':      '#22d3ee',
      '--purple':    '#a855f7',
      '--shadow':    '0 4px 24px rgba(0,0,0,0.4)',
    }
  },
  light: {
    name: 'Light',
    icon: '☀️',
    vars: {
      '--bg':        '#f0f4f8',
      '--bg-panel':  '#ffffff',
      '--bg-card':   '#ffffff',
      '--bg-hover':  '#e8f0fe',
      '--border':    '#dde3ec',
      '--border-hi': '#b8c9e0',
      '--accent':    '#0ea271',
      '--accent2':   '#2563eb',
      '--text':      '#0f172a',
      '--text-dim':  '#64748b',
      '--text-mid':  '#475569',
      '--green':     '#059669',
      '--amber':     '#d97706',
      '--red':       '#dc2626',
      '--blue':      '#2563eb',
      '--cyan':      '#0891b2',
      '--purple':    '#7c3aed',
      '--shadow':    '0 4px 24px rgba(0,0,0,0.08)',
    }
  },
  cyberpunk: {
    name: 'Cyberpunk',
    icon: '⚡',
    vars: {
      '--bg':        '#050008',
      '--bg-panel':  '#0d0015',
      '--bg-card':   '#110020',
      '--bg-hover':  '#1a0035',
      '--border':    '#3d0070',
      '--border-hi': '#7700cc',
      '--accent':    '#ff00ff',
      '--accent2':   '#00ffff',
      '--text':      '#f0e0ff',
      '--text-dim':  '#9060b0',
      '--text-mid':  '#c080e0',
      '--green':     '#00ff88',
      '--amber':     '#ffcc00',
      '--red':       '#ff0055',
      '--blue':      '#00ccff',
      '--cyan':      '#00ffff',
      '--purple':    '#ff00ff',
      '--shadow':    '0 4px 32px rgba(255,0,255,0.2)',
    }
  },
  midnight: {
    name: 'Midnight',
    icon: '🌊',
    vars: {
      '--bg':        '#060d1a',
      '--bg-panel':  '#0a1628',
      '--bg-card':   '#0d1f38',
      '--bg-hover':  '#132840',
      '--border':    '#1a3050',
      '--border-hi': '#2a5080',
      '--accent':    '#38bdf8',
      '--accent2':   '#818cf8',
      '--text':      '#e0f0ff',
      '--text-dim':  '#4a7090',
      '--text-mid':  '#7090b0',
      '--green':     '#34d399',
      '--amber':     '#fbbf24',
      '--red':       '#f87171',
      '--blue':      '#60a5fa',
      '--cyan':      '#38bdf8',
      '--purple':    '#818cf8',
      '--shadow':    '0 4px 24px rgba(0,0,0,0.5)',
    }
  },
}

export function applyTheme(themeKey) {
  const theme = THEMES[themeKey]
  if (!theme) return
  const root = document.documentElement
  Object.entries(theme.vars).forEach(([key, val]) => {
    root.style.setProperty(key, val)
  })
  localStorage.setItem('k8s-theme', themeKey)
}

export function getStoredTheme() {
  return localStorage.getItem('k8s-theme') || 'dark'
}
