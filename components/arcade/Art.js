// Original ABUMAR Arcade thumbnails (inline SVG, no external assets). One distinct scene per game.
const G = "#20543c", GD = "#173d2c", R = "#a43131", RD = "#7a1f2b", C = "#f9f5eb", Y = "#c9a45c";
const Star = ({ x, y, s = 1, f = Y }) => <path transform={`translate(${x} ${y}) scale(${s})`} d="M0-8 2.4-2.5 8-2 3.6 1.8 5 7.5 0 4.4-5 7.5-3.6 1.8-8-2-2.4-2.5Z" fill={f} />;
const Gift = ({ x, y, s = 1, body = R, rib = Y }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <rect x="-14" y="-4" width="28" height="22" rx="3" fill={body} /><rect x="-16" y="-10" width="32" height="9" rx="3" fill={body} />
    <rect x="-3" y="-10" width="6" height="28" fill={rib} /><path d="M0-10c-9-9-14-1-8 0zM0-10c9-9 14-1 8 0z" fill={rib} />
  </g>
);
const bg = (id, a, b) => (<defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient></defs>);
const Snow = () => [[14, 14], [52, 30], [96, 12], [140, 26], [28, 60], [124, 66]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 2 ? 1.6 : 2.2} fill="#fff" opacity=".8" />);

function Malam() { return (<>{bg("gm", "#1c1a33", "#3b2a4a")}<rect width="160" height="110" fill="url(#gm)" />
  <circle cx="120" cy="30" r="16" fill={C} opacity=".92" /><circle cx="126" cy="26" r="14" fill="#2a2440" /><Star x={28} y={22} s={0.9} /><Star x={64} y={14} s={0.6} /><Star x={92} y={34} s={0.5} />
  <path d="M0 96c20-14 40-14 62-6s60 8 98-6v26H0z" fill="#12101f" /><path d="M24 96l10-20 10 20zM48 96l8-14 8 14z" fill="#251f3a" />
  <path d="M70 86c0-22 10-32 22-32s22 10 22 32l-6-5-5 5-5-5-5 5-5-5-5 5-5-5z" fill={C} /><circle cx="86" cy="66" r="3" fill="#12101f" /><circle cx="100" cy="66" r="3" fill="#12101f" /><ellipse cx="93" cy="75" rx="3" ry="4" fill="#12101f" /></>); }
function Catcher() { return (<>{bg("ga", GD, G)}<rect width="160" height="110" fill="url(#ga)" /><Snow />
  <Gift x={40} y={26} s={0.8} /><Gift x={118} y={42} s={0.7} body={C} rib={R} />
  <path d="M20 108c0-24 14-34 30-34s30 10 30 34z" fill={R} /><circle cx="50" cy="66" r="14" fill="#f3d3b3" /><path d="M36 62c2-16 26-16 28 0z" fill={C} />
  <path d="M36 58c4-22 30-22 30-2l-8-4-10-10z" fill={R} /><circle cx="64" cy="48" r="4" fill={C} />
  <path d="M90 100c0-12 6-18 14-18s14 6 14 18z" fill={Y} opacity=".0" /><rect x="84" y="94" width="60" height="8" rx="4" fill={Y} /></>); }
function Memory() { const cell = (x, y, face, c) => (<g><rect x={x} y={y} width="30" height="38" rx="5" fill={face ? C : c} stroke={Y} strokeWidth="2" />{face ? <Star x={x + 15} y={y + 19} s={1.5} f={R} /> : <path d={`M${x + 6} ${y + 19}h18M${x + 15} ${y + 8}v22`} stroke={Y} strokeWidth="2" />}</g>);
  return (<>{bg("gb", RD, R)}<rect width="160" height="110" fill="url(#gb)" />{cell(14, 14, false, G)}{cell(52, 14, true)}{cell(90, 14, false, G)}{cell(128 - 14, 14, true)}{cell(14, 58, true)}{cell(52, 58, false, G)}{cell(90, 58, true)}{cell(116, 58, false, G)}</>); }
function Dice() { const d = (x, y, r, pips) => (<g transform={`translate(${x} ${y}) rotate(${r})`}><rect x="-20" y="-20" width="40" height="40" rx="8" fill={C} stroke={Y} strokeWidth="2.5" />{pips.map(([a, b], i) => <circle key={i} cx={a} cy={b} r="4" fill={R} />)}</g>);
  return (<>{bg("gc", G, GD)}<rect width="160" height="110" fill="url(#gc)" /><Snow />{d(55, 58, -14, [[-9, -9], [9, 9], [0, 0], [-9, 9], [9, -9]])}{d(106, 52, 12, [[-9, -9], [9, 9], [0, 0]])}<path d="M10 100h140" stroke={Y} strokeWidth="3" strokeDasharray="6 6" /><Star x={140} y={16} s={1.4} /></>); }
function Boxes() { return (<>{bg("gd", "#3a1030", RD)}<rect width="160" height="110" fill="url(#gd)" /><Star x={30} y={18} s={1.2} /><Star x={130} y={24} s={1} /><Star x={84} y={12} s={0.8} />
  <Gift x={36} y={70} s={1.25} body={G} /><Gift x={82} y={64} s={1.5} /><Gift x={126} y={72} s={1.2} body={C} rib={G} />
  <text x="82" y="42" textAnchor="middle" fontSize="22" fontWeight="800" fill={Y}>?</text></>); }
function Secret() { return (<>{bg("ge", G, "#0f2b1e")}<rect width="160" height="110" fill="url(#ge)" /><Snow />
  <rect x="52" y="48" width="56" height="48" rx="8" fill={Y} /><path d="M64 48v-12a16 16 0 0 1 32 0v12" fill="none" stroke={Y} strokeWidth="9" />
  <circle cx="80" cy="68" r="7" fill={RD} /><rect x="77" y="70" width="6" height="14" rx="2" fill={RD} />
  <text x="22" y="34" fontSize="20" fontWeight="800" fill={C} opacity=".9">7</text><text x="128" y="36" fontSize="20" fontWeight="800" fill={C} opacity=".9">42</text><text x="124" y="98" fontSize="18" fontWeight="800" fill={C} opacity=".7">↑↓</text></>); }
function Quiz() { return (<>{bg("gf", "#2a2a5c", "#1b1b3d")}<rect width="160" height="110" fill="url(#gf)" /><Star x={20} y={20} s={1.1} /><Star x={140} y={16} s={0.9} />
  <rect x="26" y="18" width="108" height="30" rx="8" fill={C} /><text x="80" y="39" textAnchor="middle" fontSize="19" fontWeight="800" fill={RD}>? ? ?</text>
  {[[26, 56, G], [84, 56, R], [26, 82, Y], [84, 82, G]].map(([x, y, c], i) => <g key={i}><rect x={x} y={y} width="50" height="20" rx="6" fill={c} /><text x={x + 25} y={y + 15} textAnchor="middle" fontSize="13" fontWeight="800" fill={C}>{"ABCD"[i]}</text></g>)}</>); }
function Emoji() { return (<>{bg("gg", "#f4b942", "#e08a1e")}<rect width="160" height="110" fill="url(#gg)" /><Star x={22} y={90} s={1} f={C} /><Star x={140} y={22} s={1.1} f={C} />
  <circle cx="58" cy="52" r="28" fill="#ffe27a" stroke={RD} strokeWidth="3" /><circle cx="48" cy="45" r="4" fill={RD} /><circle cx="68" cy="45" r="4" fill={RD} /><path d="M42 58q16 18 32 0" fill="none" stroke={RD} strokeWidth="4" strokeLinecap="round" />
  <circle cx="112" cy="62" r="22" fill={C} stroke={G} strokeWidth="3" /><text x="112" y="72" textAnchor="middle" fontSize="28" fontWeight="800" fill={G}>?</text></>); }
function Cake() { return (<>{bg("gh", "#691A2C", "#4f1221")}<rect width="160" height="110" fill="url(#gh)" /><Star x={24} y={20} s={1} /><Star x={136} y={26} s={0.9} />
  <rect x="44" y="56" width="72" height="34" rx="6" fill={C} /><rect x="44" y="56" width="72" height="12" rx="6" fill={Y} />
  {[62, 80, 98].map((x) => <g key={x}><rect x={x - 2} y="40" width="4" height="16" fill={Y} /><ellipse cx={x} cy="36" rx="3.5" ry="5" fill="#ffcf5a" /></g>)}</>); }
const ART = { catcher: Catcher, memory: Memory, dice: Dice, gifts: Boxes, number: Secret, quiz: Quiz, emoji: Emoji, birthday: Cake, malam: Malam };
export default function Art({ id }) {
  const A = ART[id] || Catcher;
  return <svg viewBox="0 0 160 110" className="artsvg" aria-hidden="true" focusable="false"><A /></svg>;
}
