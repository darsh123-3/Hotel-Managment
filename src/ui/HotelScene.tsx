const DAY = { sky: ['#cfeaf6', '#f3fafd'], orb: '#ffffff', orbY: 86, hill: '#bfe3d2', hill2: '#a5d6c1', wall: '#ffffff', side: '#e6f1f6', roof: '#0a6b80', glass: '#a9d6e5', lit: '#a9d6e5', trim: '#cfe1ea', tree: '#4fa386', path: '#eaf3f0', cloud: '#ffffff' }
const NIGHT: typeof DAY = { sky: ['#1b3a5e', '#3f6c8c'], orb: '#f4f7ff', orbY: 70, hill: '#24576a', hill2: '#1d4a5c', wall: '#e8f0f6', side: '#c7d6e2', roof: '#0b4a5c', glass: '#54768f', lit: '#ffe2a0', trim: '#b4c7d5', tree: '#1e5a58', path: '#34697b', cloud: '#ffffff33' }
const LIT = new Set([1, 4, 6, 9, 10, 13, 15, 18, 20, 23, 25, 26])

/** The hotel on the sign-in page. By day the windows reflect the sky; after dark some guests are in. */
export function HotelScene({ night, className }: { night: boolean; className?: string }) {
  const c = night ? NIGHT : DAY
  return (
    <svg viewBox="0 0 760 460" preserveAspectRatio="xMidYMax slice" aria-hidden className={className}>
      <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c.sky[0]} /><stop offset="1" stopColor={c.sky[1]} /></linearGradient></defs>
      <rect width="760" height="460" fill="url(#sky)" />
      <circle cx="622" cy={c.orbY} r="34" fill={c.orb} opacity=".95" />
      {night ? [[80, 60], [160, 110], [250, 48], [360, 82], [470, 40], [540, 120], [700, 160], [40, 170]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="1.8" fill="#fff" opacity=".8" />)
        : <g fill={c.cloud}><path d="M92 122a20 20 0 0 1 38-9 26 26 0 0 1 49 6 16 16 0 0 1 2 32H96a15 15 0 0 1-4-29z" /><path d="M452 74a14 14 0 0 1 27-6 18 18 0 0 1 34 4 11 11 0 0 1 1 22h-59a10 10 0 0 1-3-20z" opacity=".8" /></g>}
      <path d="M0 350c120-60 230-50 340-20s260 30 420-30v160H0z" fill={c.hill} /><path d="M0 398c150-40 300-26 420-12s230 10 340-20v94H0z" fill={c.hill2} />
      <g><rect x="120" y="236" width="120" height="164" rx="6" fill={c.side} /><rect x="520" y="236" width="120" height="164" rx="6" fill={c.side} /><path d="M112 236h136l-10-16H122zM512 236h136l-10-16H522z" fill={c.roof} /></g>
      <rect x="230" y="156" width="300" height="244" rx="8" fill={c.wall} /><path d="M218 156h324l-16-24H234z" fill={c.roof} /><path d="M352 132v-14a28 28 0 0 1 56 0v14z" fill={c.roof} /><circle cx="380" cy="118" r="9" fill={c.wall} />
      {[0, 1, 2].flatMap((r) => [0, 1, 2, 3, 4, 5].map((i) => <g key={`${r}${i}`}><path d={`M${254 + i * 44} ${212 + r * 52}v-22a13 13 0 0 1 26 0v22z`} fill={LIT.has(r * 6 + i) ? c.lit : c.glass} /><rect x={250 + i * 44} y={212 + r * 52} width="34" height="4" rx="2" fill={c.trim} /></g>))}
      {[140, 552].flatMap((x, k) => [0, 1, 2].flatMap((r) => [0, 1].map((i) => <rect key={`${x}${r}${i}`} x={x + i * 42} y={256 + r * 46} width="26" height="30" rx="5" fill={LIT.has(18 + k * 4 + r + i) ? c.lit : c.glass} />)))}
      <rect x="344" y="340" width="72" height="60" fill={c.wall} /><path d="M352 400v-32a28 28 0 0 1 56 0v32z" fill={night ? c.lit : c.roof} /><path d="M330 344h100l-9-15h-82z" fill={c.roof} />
      <path d="M352 400h56l44 60H308z" fill={c.path} />
      {[[64, 378, 30], [96, 392, 22], [690, 372, 32], [656, 392, 21]].map(([x, y, r]) => <g key={x}><rect x={x - 3} y={y} width="6" height={r + 14} rx="3" fill={c.roof} opacity=".55" /><circle cx={x} cy={y - 4} r={r} fill={c.tree} /></g>)}
    </svg>
  )
}
