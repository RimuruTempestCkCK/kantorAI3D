import React, { useEffect, useMemo, useRef, useState } from 'react';

/* ── Isometric math (12×12 multi-room floorplan) ── */
const A = 38, B = 19, OX = 490, OY = 165, N = 12, H = 140, W = 980;

const ST_COLORS = {
  working: '#3ddc97', idle: '#f5b94a', waiting: '#f5b94a',
  resting: '#8892c9', error: '#ff6b6b',
};
const COL = ['#ff6b6b','#3ddc97','#4aa8ff','#f5b94a','#c58bff','#ff9ad5'];

const P  = (x, y, z = 0) => [OX + (x - y) * A, OY + (x + y) * B - z];
const pt = (arr) => arr.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');

/* ── Room definitions & desk slots per department ── */
const ROOM_SLOTS = {
  tech: [
    [6.8, 1.5], [9.4, 1.5], [7.0, 3.8], [9.6, 3.8],
    [6.8, 2.6], [9.4, 2.6],
  ],
  creative: [
    [1.0, 7.3], [3.2, 7.3], [1.0, 9.7], [3.2, 9.7],
    [1.0, 8.5], [3.2, 8.5],
  ],
  management: [
    [6.6, 7.3], [6.6, 9.7], [8.5, 7.3], [8.5, 9.7],
  ],
};

const ROOM_HUBS = {
  boss:       [3.0, 3.6],
  tech:       [8.6, 2.9],
  creative:   [2.75, 8.7],
  management: [8.8, 8.7],
};

/* Doorways connecting adjacent rooms */
const DOORS = {
  'boss|tech':           [5.5, 2.95],
  'tech|boss':           [5.5, 2.95],
  'boss|creative':       [2.75, 5.8],
  'creative|boss':       [2.75, 5.8],
  'tech|management':     [8.95, 5.8],
  'management|tech':     [8.95, 5.8],
  'creative|management': [5.5, 8.75],
  'management|creative': [5.5, 8.75],
};

/* Build a wall-safe waypoint path between any two rooms */
function buildRoomPath(fromRoom, toRoom, targetXY) {
  if (fromRoom === toRoom) return [targetXY];
  const directDoor = DOORS[`${fromRoom}|${toRoom}`];
  if (directDoor) return [directDoor, targetXY];

  /* Diagonal rooms: route through an adjacent room */
  const via = (fromRoom === 'boss' || toRoom === 'boss') ? 'tech' : 'management';
  const d1 = DOORS[`${fromRoom}|${via}`];
  const d2 = DOORS[`${via}|${toRoom}`];
  if (d1 && d2) return [d1, ROOM_HUBS[via], d2, targetXY];
  return [targetXY];
}

/* Map each employee to their department room */
function getEmployeeRoom(emp) {
  const role = `${emp.role_title || ''} ${emp.department || ''} ${emp.slug || ''}`.toLowerCase();
  if (emp.is_manager || /manager|lead|manajemen|coord/.test(role)) return 'management';
  if (/engineer|program|dev|tech|qa|quality|test/.test(role)) return 'tech';
  if (/research|riset|data/.test(role)) return 'tech';
  if (/design|ui|ux|kreatif|creative/.test(role)) return 'creative';
  if (/market|growth|doc|operat|content|writing/.test(role)) return 'creative';
  return 'tech'; // fallback ke tech agar tidak menumpuk di management
}

/* Partition wall segments (split into short tiles for clean painter's sorting) */
const PARTITION_SEGMENTS = [
  // Vertical divider along x = 5.5 (doorways at y=2.2..3.7 and y=8.0..9.5)
  { x: 5.44, y: 0.0, w: 0.12, d: 1.1 },
  { x: 5.44, y: 1.1, w: 0.12, d: 1.1 },
  { x: 5.44, y: 3.7, w: 0.12, d: 1.4 },
  { x: 5.44, y: 5.1, w: 0.12, d: 1.4 },
  { x: 5.44, y: 6.5, w: 0.12, d: 1.5 },
  { x: 5.44, y: 9.5, w: 0.12, d: 1.25 },
  { x: 5.44, y: 10.75, w: 0.12, d: 1.25 },
  // Horizontal divider along y = 5.8 (doorways at x=2.0..3.5 and x=8.2..9.7)
  { x: 0.0, y: 5.74, w: 1.0, d: 0.12 },
  { x: 1.0, y: 5.74, w: 1.0, d: 0.12 },
  { x: 3.5, y: 5.74, w: 1.5, d: 0.12 },
  { x: 5.0, y: 5.74, w: 1.6, d: 0.12 },
  { x: 6.6, y: 5.74, w: 1.6, d: 0.12 },
  { x: 9.7, y: 5.74, w: 1.15, d: 0.12 },
  { x: 10.85, y: 5.74, w: 1.15, d: 0.12 },
];

/* ─── Static isometric box ─── */
function IsoBox({ x, y, w, d, h, c, z0 = 0 }) {
  return (
    <>
      <polygon points={pt([P(x+w,y,z0),P(x+w,y+d,z0),P(x+w,y+d,h),P(x+w,y,h)])} fill={c[2]} />
      <polygon points={pt([P(x,y+d,z0),P(x+w,y+d,z0),P(x+w,y+d,h),P(x,y+d,h)])} fill={c[1]} />
      <polygon points={pt([P(x,y,h),P(x+w,y,h),P(x+w,y+d,h),P(x,y+d,h)])}       fill={c[0]} />
    </>
  );
}

/* ─── Partition wall with subtle glass top ─── */
function PartitionWall({ x, y, w, d }) {
  return (
    <g>
      <IsoBox x={x} y={y} w={w} d={d} h={34} z0={0} c={['#424d99', '#2b3473', '#1e2557']} />
      <polygon
        points={pt([P(x,y,52),P(x+w,y,52),P(x+w,y+d,52),P(x,y+d,52)])}
        fill="rgba(168, 210, 255, 0.35)"
      />
      <polygon
        points={pt([P(x,y+d,34),P(x+w,y+d,34),P(x+w,y+d,52),P(x,y+d,52)])}
        fill="rgba(130, 185, 255, 0.22)"
        stroke="rgba(190, 222, 255, 0.45)"
        strokeWidth="0.8"
      />
      <polygon
        points={pt([P(x+w,y,34),P(x+w,y+d,34),P(x+w,y+d,52),P(x+w,y,52)])}
        fill="rgba(110, 165, 245, 0.18)"
        stroke="rgba(190, 222, 255, 0.4)"
        strokeWidth="0.8"
      />
    </g>
  );
}

/* ─── Wrap bubble text ─── */
function wrapText(t) {
  if (!t) return [];
  if (t.length <= 28) return [t];
  let i = t.lastIndexOf(' ', 28); if (i < 8) i = 28;
  return [t.slice(0, i), t.slice(i).trim().slice(0, 30)];
}

/* ═══════════════════════════════════════════════════
   Walking Figure (used when an employee walks between rooms)
   ═══════════════════════════════════════════════════ */
function WalkingFigure({ wx, wy, cfg = {}, status, walkPhase, moving = true, onClick }) {
  const [sx, sy] = P(wx, wy, 0);
  const skin  = cfg.skin  || '#f0b27a';
  const hair  = cfg.hair  || '#222222';
  const shirt = cfg.shirt || '#4aa8e8';
  const sc    = ST_COLORS[status] || '#f5b94a';

  const lLeg = moving ? Math.sin(walkPhase) * 7 : 0;
  const rLeg = moving ? Math.sin(walkPhase + Math.PI) * 7 : 0;
  const lArm = moving ? Math.sin(walkPhase + Math.PI) * 6 : -2;
  const rArm = moving ? Math.sin(walkPhase) * 6 : 2;
  const bob  = moving ? Math.abs(Math.sin(walkPhase)) * 1.8 : Math.sin(walkPhase * 0.35) * 0.6;

  return (
    <g className="ag" onClick={onClick}>
      {/* shadow */}
      <ellipse cx={sx} cy={sy} rx={9} ry={4.5} fill="rgba(10,14,44,0.22)" />
      {/* legs */}
      <line x1={sx-4} y1={sy-22-bob} x2={sx-5+lLeg} y2={sy-2} stroke="#2d3063" strokeWidth="7" strokeLinecap="round"/>
      <line x1={sx+4} y1={sy-22-bob} x2={sx+5+rLeg} y2={sy-2} stroke="#2d3063" strokeWidth="7" strokeLinecap="round"/>
      {/* body */}
      <rect x={sx-9} y={sy-45-bob} width={18} height={24} rx={7} fill={shirt} />
      {/* arms */}
      <line x1={sx-9} y1={sy-40-bob} x2={sx-12+lArm} y2={sy-24-bob} stroke={skin} strokeWidth="6" strokeLinecap="round"/>
      <line x1={sx+9} y1={sy-40-bob} x2={sx+12+rArm} y2={sy-24-bob} stroke={skin} strokeWidth="6" strokeLinecap="round"/>
      {/* long hair behind */}
      {cfg.long && <rect x={sx-10.5} y={sy-62-bob} width={21} height={21} rx={9} fill={hair} />}
      {/* head */}
      <circle cx={sx} cy={sy-55-bob} r={9.5} fill={skin} />
      <path d={`M${sx-10} ${sy-54-bob}A10 10 0 0 1 ${sx+10} ${sy-54-bob}Z`} fill={hair} />
      {cfg.glass ? (
        <>
          <circle cx={sx-3.8} cy={sy-54-bob} r={3} fill="none" stroke="#222" strokeWidth="1.3"/>
          <circle cx={sx+3.8} cy={sy-54-bob} r={3} fill="none" stroke="#222" strokeWidth="1.3"/>
        </>
      ) : (
        <>
          <circle cx={sx-3.2} cy={sy-54-bob} r={1.2} fill="#222"/>
          <circle cx={sx+3.2} cy={sy-54-bob} r={1.2} fill="#222"/>
        </>
      )}
      <circle cx={sx+12} cy={sy-61-bob} r={3.5} fill={sc} />
    </g>
  );
}

/* ═══════════════════════════════════════════════════
   Workstation: Chair + (optional Seated Person) + Desk + Monitor
   ═══════════════════════════════════════════════════ */
function Workstation({
  emp, x, y, time, isSeated = true, isBoss = false, isListening = false, onSelect,
}) {
  const cfg   = emp?.avatar_config || {};
  const skin  = cfg.skin  || '#f0b27a';
  const hair  = cfg.hair  || '#222222';
  const shirt = cfg.shirt || '#4aa8e8';
  const sc    = isBoss ? '#f5b94a' : (ST_COLORS[emp?.status] || '#f5b94a');

  const phase = ((Number(emp?.id) || 1) * 1.73 + (x + y) * 0.61);
  const t     = time * 0.001;

  const typeFreq    = isBoss ? 7.8 : 9.5;
  /* When listening: stop typing, arms rest, head turns toward visitor side */
  const lTap        = isListening ? 0 : Math.max(0, Math.sin(t * typeFreq + phase)) * 2.4;
  const rTap        = isListening ? 0 : Math.max(0, Math.sin(t * typeFreq + phase + Math.PI)) * 2.4;
  const lDrift      = isListening ? 0.06 : Math.sin(t * 2.5 + phase) * 0.025;
  const rDrift      = isListening ? -0.04 : Math.cos(t * 2.2 + phase) * 0.025;
  const breathe     = Math.sin(t * 2.6 + phase) * (isListening ? 1.2 : 0.8);
  const headBob     = isListening
    ? Math.sin(t * 1.1 + phase) * 1.4   /* slow nod while listening */
    : Math.sin(t * 3.6 + phase) * 0.7;
  /* Listening: head turns toward +x (the visitor side from desk). */
  const headLook    = isListening
    ? 0.09 + Math.sin(t * 0.8 + phase) * 0.02
    : Math.sin(t * 1.4 + phase) * 0.02;
  const screenPulse = 0.20 + 0.14 * Math.sin(t * 4.2 + phase);

  const dw = isBoss ? 1.85 : 1.55;
  const dd = isBoss ? 1.00 : 0.90;
  const cx = x + dw / 2;
  const cy = y - 0.34;

  const baseCenter = P(cx, cy, 1);
  const poleTop    = P(cx, cy, 15);

  const hipL  = P(cx - 0.12, cy + 0.02, 19);
  const hipR  = P(cx + 0.12, cy + 0.02, 19);
  const kneeL = P(cx - 0.13, cy + 0.32, 18);
  const kneeR = P(cx + 0.13, cy + 0.32, 18);
  const footL = P(cx - 0.13, cy + 0.36, 2);
  const footR = P(cx + 0.13, cy + 0.36, 2);

  const pelvisCenter = P(cx, cy + 0.01, 19);
  const chestCenter  = P(cx, cy + 0.06, 38 + breathe);
  const shoulderL    = P(cx - 0.19, cy + 0.05, 41 + breathe);
  const shoulderR    = P(cx + 0.19, cy + 0.05, 41 + breathe);
  const elbowL       = P(cx - 0.21, cy + 0.22, 32 + breathe * 0.5);
  const elbowR       = P(cx + 0.21, cy + 0.22, 32 + breathe * 0.5);
  const handL        = P(cx - 0.13 + lDrift, y + 0.20, 28.5 + lTap);
  const handR        = P(cx + 0.13 + rDrift, y + 0.20, 28.5 + rTap);
  const headPos      = P(cx + headLook, cy + 0.07, 53 + breathe + headBob);

  const casters = [
    P(cx - 0.22, cy - 0.20, 1),
    P(cx + 0.22, cy - 0.20, 1),
    P(cx - 0.22, cy + 0.20, 1),
    P(cx + 0.22, cy + 0.20, 1),
  ];

  const chairColors = isBoss
    ? ['#8a4b2a', '#68361c', '#472310']
    : ['#4c5491', '#343b70', '#232854'];
  const deskColors = isBoss
    ? ['#c98b4b', '#ab7138', '#8c5928']
    : ['#ecc983', '#d8ad62', '#c39a50'];

  return (
    <g className="ag" onClick={onSelect}>
      {/* ── 1. CHAIR ── */}
      {casters.map((cPos, idx) => (
        <g key={idx}>
          <line x1={baseCenter[0]} y1={baseCenter[1] - 2} x2={cPos[0]} y2={cPos[1]}
            stroke="#1e244d" strokeWidth="3" strokeLinecap="round" />
          <circle cx={cPos[0]} cy={cPos[1]} r="2" fill="#0d1130" />
        </g>
      ))}
      <line x1={baseCenter[0]} y1={baseCenter[1] - 2} x2={poleTop[0]} y2={poleTop[1]}
        stroke="#2c3366" strokeWidth="4.5" strokeLinecap="round" />
      <IsoBox x={cx - 0.25} y={cy - 0.27} w={0.50} d={0.08} h={isBoss ? 48 : 44} z0={19} c={chairColors} />
      <IsoBox x={cx - 0.27} y={cy - 0.22} w={0.54} d={0.45} h={18} z0={14} c={chairColors} />
      <IsoBox x={cx - 0.29} y={cy - 0.14} w={0.05} d={0.30} h={24} z0={18} c={['#3a4172', '#262c58', '#1a1f42']} />
      <IsoBox x={cx + 0.24} y={cy - 0.14} w={0.05} d={0.30} h={24} z0={18} c={['#3a4172', '#262c58', '#1a1f42']} />

      {/* ── 2. SEATED LOWER BODY ── */}
      {isSeated && (
        <>
          <ellipse cx={pelvisCenter[0]} cy={pelvisCenter[1]} rx={9.5} ry={5} fill="#252957" />
          <line x1={hipL[0]} y1={hipL[1]} x2={kneeL[0]} y2={kneeL[1]} stroke="#2d3063" strokeWidth="7.5" strokeLinecap="round" />
          <line x1={hipR[0]} y1={hipR[1]} x2={kneeR[0]} y2={kneeR[1]} stroke="#2d3063" strokeWidth="7.5" strokeLinecap="round" />
          <line x1={kneeL[0]} y1={kneeL[1]} x2={footL[0]} y2={footL[1]} stroke="#242754" strokeWidth="6.8" strokeLinecap="round" />
          <line x1={kneeR[0]} y1={kneeR[1]} x2={footR[0]} y2={footR[1]} stroke="#242754" strokeWidth="6.8" strokeLinecap="round" />
        </>
      )}

      {/* ── 3. DESK ── */}
      <IsoBox x={x}         y={y} w={0.12} d={dd - 0.05} h={22} c={[deskColors[1], deskColors[2], '#784a1e']} />
      <IsoBox x={x + dw - 0.12} y={y} w={0.12} d={dd - 0.05} h={22} c={[deskColors[1], deskColors[2], '#784a1e']} />
      <IsoBox x={x}         y={y} w={dw}   d={dd}        h={27} z0={22} c={deskColors} />

      {/* Screen glow on desk */}
      <polygon
        points={pt([
          P(x + dw * 0.28, y + 0.22, 27.2),
          P(x + dw * 0.72, y + 0.22, 27.2),
          P(x + dw * 0.72, y + 0.56, 27.2),
          P(x + dw * 0.28, y + 0.56, 27.2),
        ])}
        fill={`rgba(74, 168, 255, ${screenPulse.toFixed(2)})`}
      />

      {/* Keyboard & Mouse */}
      <IsoBox x={cx - 0.28} y={y + 0.13} w={0.56} d={0.18} h={28.5} z0={27} c={['#2a315e','#1d2347','#141936']} />
      <IsoBox x={cx + 0.34} y={y + 0.15} w={0.10} d={0.13} h={28.5} z0={27} c={['#36407a','#222954','#171c3b']} />

      {/* ── 4. SEATED UPPER BODY ── */}
      {isSeated && (
        <>
          <polygon
            points={`
              ${(pelvisCenter[0] - 8.5).toFixed(1)},${(pelvisCenter[1] - 2).toFixed(1)}
              ${(pelvisCenter[0] + 8.5).toFixed(1)},${(pelvisCenter[1] - 2).toFixed(1)}
              ${(chestCenter[0] + 10.5).toFixed(1)},${(chestCenter[1] - 4).toFixed(1)}
              ${(chestCenter[0] - 10.5).toFixed(1)},${(chestCenter[1] - 4).toFixed(1)}
            `}
            fill={shirt}
          />
          <rect x={chestCenter[0] - 10.5} y={chestCenter[1] - 7} width={21} height={14} rx={6} fill={shirt} />

          {/* Long hair behind */}
          {cfg.long && <rect x={headPos[0] - 10.8} y={headPos[1] - 6} width={21.6} height={21} rx={9.5} fill={hair} />}
          {/* Head */}
          <circle cx={headPos[0]} cy={headPos[1]} r={9.8} fill={skin} />
          <path d={`M${headPos[0] - 10.2} ${headPos[1] + 1}A10.2 10.2 0 0 1 ${headPos[0] + 10.2} ${headPos[1] + 1}Z`} fill={hair} />

          {cfg.glass ? (
            <>
              <circle cx={headPos[0] - 3.8} cy={headPos[1] + 1.5} r={3.1} fill="none" stroke="#222" strokeWidth="1.3" />
              <circle cx={headPos[0] + 3.8} cy={headPos[1] + 1.5} r={3.1} fill="none" stroke="#222" strokeWidth="1.3" />
            </>
          ) : (
            <>
              <circle cx={headPos[0] - 3.2} cy={headPos[1] + 1.5} r={1.2} fill="#222" />
              <circle cx={headPos[0] + 3.2} cy={headPos[1] + 1.5} r={1.2} fill="#222" />
            </>
          )}

          {/* Typing Arms & Hands — or resting on desk while listening */}
          {isListening ? (
            /* Arms resting on desk, slightly apart — listening pose */
            <>
              <polyline
                points={`${shoulderL[0].toFixed(1)},${shoulderL[1].toFixed(1)} ${elbowL[0].toFixed(1)},${elbowL[1].toFixed(1)} ${(handL[0] - 6).toFixed(1)},${(handL[1] + 2).toFixed(1)}`}
                fill="none" stroke={shirt} strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round"
              />
              <polyline
                points={`${shoulderR[0].toFixed(1)},${shoulderR[1].toFixed(1)} ${elbowR[0].toFixed(1)},${elbowR[1].toFixed(1)} ${(handR[0] + 6).toFixed(1)},${(handR[1] + 2).toFixed(1)}`}
                fill="none" stroke={shirt} strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round"
              />
              <circle cx={handL[0] - 6} cy={handL[1] + 2} r="2.9" fill={skin} />
              <circle cx={handR[0] + 6} cy={handR[1] + 2} r="2.9" fill={skin} />
            </>
          ) : (
            <>
              <polyline
                points={`${shoulderL[0].toFixed(1)},${shoulderL[1].toFixed(1)} ${elbowL[0].toFixed(1)},${elbowL[1].toFixed(1)} ${handL[0].toFixed(1)},${handL[1].toFixed(1)}`}
                fill="none" stroke={shirt} strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round"
              />
              <polyline
                points={`${shoulderR[0].toFixed(1)},${shoulderR[1].toFixed(1)} ${elbowR[0].toFixed(1)},${elbowR[1].toFixed(1)} ${handR[0].toFixed(1)},${handR[1].toFixed(1)}`}
                fill="none" stroke={shirt} strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round"
              />
              <circle cx={handL[0]} cy={handL[1]} r="2.9" fill={skin} />
              <circle cx={handR[0]} cy={handR[1]} r="2.9" fill={skin} />
            </>
          )}

          {/* Status dot */}
          <circle cx={headPos[0] + 12} cy={headPos[1] - 5} r={3.3} fill={sc} />
        </>
      )}

      {/* ── 5. MONITOR ── */}
      <IsoBox x={cx - 0.06} y={y + 0.56} w={0.12} d={0.09} h={32} z0={27} c={['#2a3059','#191e42','#111533']} />
      <IsoBox x={cx - (isBoss ? 0.42 : 0.34)} y={y + 0.56} w={isBoss ? 0.84 : 0.68} d={0.07} h={53} z0={32} c={['#3a4172','#1d2350','#141a40']} />
      <circle
        cx={P(cx + (isBoss ? 0.35 : 0.27), y + 0.63, 35)[0]}
        cy={P(cx + (isBoss ? 0.35 : 0.27), y + 0.63, 35)[1]}
        r="1.8"
        fill="#3ddc97"
        opacity={(0.45 + 0.55 * Math.abs(Math.sin(t * 3 + phase))).toFixed(2)}
      />
    </g>
  );
}

/* ═══════════════════════════════════════════════════
   Main component
   ═══════════════════════════════════════════════════ */
export default function IsometricOffice({
  employees, selectedId, onSelect, bubbles, boardNotes = [], isDiscussing = false,
}) {
  /* ── Clock ── */
  const now = new Date();
  const mm  = now.getMinutes() * 6;
  const hh  = (now.getHours() % 12) * 30 + now.getMinutes() / 2;
  const hand = (angle, len) => ({
    x2: 260 + len * Math.sin((angle * Math.PI) / 180),
    y2: -84 - len * Math.cos((angle * Math.PI) / 180),
  });
  const hPos = hand(hh, 8), mPos = hand(mm, 11);

  /* ── Assign each employee to their department room & desk slot ── */
  const layout = useMemo(() => {
    const counters = { tech: 0, creative: 0, management: 0 };
    const map = {};
    employees.forEach(emp => {
      const room = getEmployeeRoom(emp);
      const slots = ROOM_SLOTS[room] || ROOM_SLOTS.management;
      const idx = counters[room] % slots.length;
      counters[room]++;
      const [dx, dy] = slots[idx];
      map[emp.id] = {
        room,
        deskX: dx,
        deskY: dy,
        seatX: dx + 0.775,
        seatY: dy - 0.34,
      };
    });
    return map;
  }, [employees]);

  /* ── Live state: animTime + per-employee walk/listen state ── */
  const [animTime, setAnimTime]     = useState(0);
  const [walkStates, setWalkStates] = useState({});
  /*
   * walkRef[id] = {
   *   x, y          – current world position
   *   walking       – true while out of chair (walking OR standing beside colleague)
   *   moving        – true while actively locomoting (legs swing)
   *   returning     – true on the way back home
   *   waypoints     – [{x,y}, …] remaining path
   *   targetRoom    – room they are heading to / currently in
   *   isHost        – they are the seated listener this round
   * }
   */
  const walkRef      = useRef({});
  const isDiscRef    = useRef(isDiscussing);
  const hostIdsRef   = useRef(new Set());   // IDs of listeners this round
  const rafRef       = useRef(null);

  /* ── Initialize walkRef entries whenever layout changes ── */
  useEffect(() => {
    employees.forEach(emp => {
      const info = layout[emp.id];
      if (!info || walkRef.current[emp.id]) return;
      walkRef.current[emp.id] = {
        x: info.seatX, y: info.seatY,
        walking: false, moving: false, returning: false,
        waypoints: [], targetRoom: info.room, isHost: false,
      };
    });
  }, [employees, layout]);

  /* ── React to discussion start / end ── */
  useEffect(() => {
    const wasDiscussing = isDiscRef.current;
    isDiscRef.current = isDiscussing;

    /* Ensure all walk entries exist before we mutate them */
    employees.forEach(emp => {
      const info = layout[emp.id];
      if (!info || walkRef.current[emp.id]) return;
      walkRef.current[emp.id] = {
        x: info.seatX, y: info.seatY,
        walking: false, moving: false, returning: false,
        waypoints: [], targetRoom: info.room, isHost: false,
      };
    });

    if (isDiscussing && !wasDiscussing && employees.length > 1) {
      /* ── DISCUSSION STARTED: plan who visits whom ── */
      hostIdsRef.current = new Set();
      const visitors = [];

      /* Reset isHost for everyone */
      Object.values(walkRef.current).forEach(st => { st.isHost = false; });

      const byRole = re =>
        employees.find(e => re.test(`${e.role_title} ${e.department} ${e.name}`.toLowerCase()));

      const programmer = byRole(/program|engineer|dev/);
      const designer   = byRole(/design|ui|ux/);
      const marketing  = byRole(/market|growth/);
      const researcher = byRole(/research|riset/);
      const qa         = byRole(/qa|quality/);
      const manager    = byRole(/manager|manajemen/);
      const doc        = byRole(/doc|operat|content/);

      /* Define visitor→host pairs based on natural collaboration */
      const candidatePairs = [
        [designer,   programmer],   // Designer pergi ke Programmer
        [researcher, qa || manager],// Researcher pergi ke QA atau Manager
        [doc,        manager || programmer], // Documentation pergi ke Manager
        [marketing,  manager],      // Marketing pergi ke Manager / Ruang Bos
      ];

      const usedVisitors = new Set();
      const usedHosts    = new Set();

      candidatePairs.forEach(([visitor, host]) => {
        if (!visitor || !host) return;
        if (visitor.id === host.id) return;
        if (usedVisitors.has(visitor.id) || usedHosts.has(host.id)) return;
        usedVisitors.add(visitor.id);
        usedHosts.add(host.id);
        visitors.push({ visitor, host });
      });

      /* Fallback: pair up remaining employees if no named pairs matched */
      if (visitors.length === 0) {
        const half = Math.ceil(employees.length / 2);
        for (let i = 0; i < half; i++) {
          const v = employees[i];
          const h = employees[employees.length - 1 - i];
          if (!v || !h || v.id === h.id) continue;
          visitors.push({ visitor: v, host: h });
        }
      }

      /* Dispatch each visitor toward their host's desk */
      visitors.forEach(({ visitor, host }) => {
        const vSt   = walkRef.current[visitor.id];
        const vInfo = layout[visitor.id];
        const hInfo = layout[host.id];
        if (!vSt || !vInfo || !hInfo) return;

        /* Mark host as listener */
        const hSt = walkRef.current[host.id];
        if (hSt) hSt.isHost = true;
        hostIdsRef.current.add(host.id);

        /* Stand beside the host's desk (slightly to the +x side) */
        const standXY = [hInfo.deskX + hInfo.deskX > 6 ? -0.6 : 1.9, hInfo.deskY + 0.4];
        const path    = buildRoomPath(vInfo.room, hInfo.room, standXY);

        vSt.walking     = true;
        vSt.moving      = true;
        vSt.returning   = false;
        vSt.targetRoom  = hInfo.room;
        vSt.waypoints   = path;
        vSt.isHost      = false;
      });

    } else if (!isDiscussing && wasDiscussing) {
      /* ── DISCUSSION ENDED: everyone walks back to their chair ── */
      hostIdsRef.current = new Set();
      employees.forEach(emp => {
        const st   = walkRef.current[emp.id];
        const info = layout[emp.id];
        if (!st || !info) return;
        st.isHost = false;
        if (st.walking && !st.returning) {
          st.returning  = true;
          st.moving     = true;
          st.waypoints  = buildRoomPath(st.targetRoom || info.room, info.room, [info.seatX, info.seatY]);
        }
      });
    }
  }, [isDiscussing, employees, layout]);

  /* ── Single RAF loop: advances walk positions, drives animTime ── */
  useEffect(() => {
    const SPEED = 0.045;
    let lastUpdate = 0;

    const tick = nowTs => {
      if (nowTs - lastUpdate >= 33) {
        lastUpdate = nowTs;
        setAnimTime(nowTs);

        const snap = {};
        let anyWalking = false;

        employees.forEach(emp => {
          const info = layout[emp.id];
          const st   = walkRef.current[emp.id];
          if (!info || !st) return;

          if (st.walking) {
            anyWalking = true;
            const wp = st.waypoints[0];

            if (!wp) {
              if (st.returning) {
                /* Snapped back to chair */
                st.x        = info.seatX;
                st.y        = info.seatY;
                st.walking  = false;
                st.moving   = false;
                st.returning = false;
              } else {
                /* Arrived beside colleague — stand still and talk/listen */
                st.moving = false;
              }
            } else {
              st.moving   = true;
              const dx   = wp[0] - st.x;
              const dy   = wp[1] - st.y;
              const dist = Math.hypot(dx, dy);
              if (dist <= SPEED + 0.01) {
                st.x = wp[0]; st.y = wp[1];
                st.waypoints.shift();
              } else {
                st.x += (dx / dist) * SPEED;
                st.y += (dy / dist) * SPEED;
              }
            }
          }

          snap[emp.id] = {
            x: st.x, y: st.y,
            walking: st.walking,
            moving:  st.moving,
            isHost:  st.isHost,
            phase:   nowTs * 0.012,
          };
        });

        if (anyWalking || Object.keys(snap).length) setWalkStates(snap);
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [employees, layout]);

  /* ── Board notes ── */
  const notes = boardNotes.length
    ? boardNotes.slice(0, 6)
    : ['AI Manager','Gemini API','SQLite Ready','Workspace','Knowledge','QA Check'];

  /* ── Build depth-sorted render list (walls + furniture + workstations + walking agents) ── */
  const renderItems = [];

  // 1. Partition walls
  PARTITION_SEGMENTS.forEach((seg, idx) => {
    renderItems.push({
      key: `wall-${idx}`,
      depth: seg.x + seg.w / 2 + seg.y + seg.d / 2,
      render: () => <PartitionWall x={seg.x} y={seg.y} w={seg.w} d={seg.d} />,
    });
  });

  // 2. Boss Roni Workstation (always seated in Ruang Bos)
  renderItems.push({
    key: 'boss-roni',
    depth: 1.6 + 0.9 + 1.8 + 0.5,
    render: () => (
      <Workstation
        emp={{
          id: 'boss-roni',
          name: 'Bos Roni',
          role_title: 'Owner / CEO',
          status: 'working',
          avatar_config: { skin: '#e9b48a', hair: '#1d1d2b', shirt: '#1a2166', glass: true },
        }}
        x={1.6}
        y={1.8}
        time={animTime}
        isSeated={true}
        isBoss={true}
        onSelect={() => {}}
      />
    ),
  });

  // Boss room visitor sofa
  renderItems.push({
    key: 'boss-sofa',
    depth: 1.2 + 4.3,
    render: () => (
      <g>
        <IsoBox x={0.7} y={3.8} w={1.3} d={0.6} h={14} z0={0} c={['#4c5491', '#343b70', '#232854']} />
        <IsoBox x={0.7} y={4.28} w={1.3} d={0.14} h={28} z0={14} c={['#5963a8', '#3e4785', '#2a3061']} />
      </g>
    ),
  });

  // 3. Meeting table in Ruang Manajemen & Diskusi
  renderItems.push({
    key: 'meeting-table',
    depth: 9.2 + 8.6,
    render: () => (
      <g>
        <IsoBox x={9.05} y={8.45} w={0.3} d={0.3} h={20} z0={0} c={['#2a3059', '#191e42', '#111533']} />
        <IsoBox x={8.5} y={7.9} w={1.4} d={1.4} h={25} z0={20} c={['#d8ad62', '#c39a50', '#a67e3b']} />
      </g>
    ),
  });

  // 4. Server Rack & Plant
  renderItems.push({
    key: 'server-rack',
    depth: 10.8 + 10.6,
    render: () => {
      const serverLight = P(10.85, 11.1, 32);
      const serverText  = P(10.85, 11.1, 52);
      return (
        <g>
          <IsoBox x={10.4} y={10.4} w={0.9} d={0.9} h={20} c={['#ecc983','#d8ad62','#c39a50']}/>
          <IsoBox x={10.6} y={10.6} w={0.5} d={0.5} h={40} c={['#2a2f55','#151a3a','#0d1130']} z0={20}/>
          <circle className="blink" cx={serverLight[0]} cy={serverLight[1]} r="2.6" fill="#3ddc97"/>
          <text x={serverText[0]} y={serverText[1]} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#2447e0">
            Gemini API
          </text>
        </g>
      );
    },
  });

  // 5. Employee Workstations + Walking Employees
  employees.forEach(emp => {
    const info = layout[emp.id];
    if (!info) return;
    const ws = walkStates[emp.id];
    const isWalking   = Boolean(ws?.walking);
    const isListening = Boolean(ws?.isHost) && isDiscussing;

    renderItems.push({
      key: `ws-${emp.id}`,
      depth: info.deskX + 0.77 + info.deskY + 0.45,
      render: () => (
        <Workstation
          emp={emp}
          x={info.deskX}
          y={info.deskY}
          time={animTime}
          isSeated={!isWalking}
          isBoss={false}
          isListening={isListening}
          onSelect={() => onSelect(emp.id)}
        />
      ),
    });

    if (isWalking && ws) {
      renderItems.push({
        key: `walk-${emp.id}`,
        depth: ws.x + ws.y,
        render: () => (
          <WalkingFigure
            wx={ws.x}
            wy={ws.y}
            cfg={emp.avatar_config || {}}
            status={emp.status}
            walkPhase={ws.phase}
            moving={ws.moving}
            onClick={() => onSelect(emp.id)}
          />
        ),
      });
    }
  });

  renderItems.sort((a, b) => a.depth - b.depth);

  const bossLabelPos     = P(2.2, 5.3, 2);
  const techLabelPos     = P(10.5, 5.2, 2);
  const creativeLabelPos = P(1.8, 11.4, 2);
  const mgmtLabelPos     = P(8.4, 11.4, 2);
  const plantPos         = P(11.3, 4.9, 28);

  return (
    <div className="stage">
      <svg viewBox={`0 0 ${W} 680`} role="img" aria-label="Kantor AI Studio Roni">
        {/* ── Base & Outer Walls ── */}
        <polygon points={pt([P(0,N,0),P(N,N,0),P(N,N,-14),P(0,N,-14)])} fill="#9aa3d6" />
        <polygon points={pt([P(N,0,0),P(N,N,0),P(N,N,-14),P(N,0,-14)])} fill="#7d87c4" />
        <polygon points={pt([P(0,0,0),P(0,N,0),P(0,N,H),P(0,0,H)])} fill="#16206b" />
        <polygon points={pt([P(0,0,0),P(N,0,0),P(N,0,H),P(0,0,H)])} fill="#2447e0" />
        <polygon points={pt([P(0,0),P(N,0),P(N,N),P(0,N)])} fill="#dfe3f6" />

        {/* ── Room Floor Zones ── */}
        {/* Ruang Bos */}
        <polygon points={pt([P(0,0),P(5.5,0),P(5.5,5.8),P(0,5.8)])} fill="rgba(245, 185, 74, 0.14)" />
        {/* Ruang Tech & QA */}
        <polygon points={pt([P(5.5,0),P(N,0),P(N,5.8),P(5.5,5.8)])} fill="rgba(74, 168, 255, 0.10)" />
        {/* Ruang Kreatif & Marketing */}
        <polygon points={pt([P(0,5.8),P(5.5,5.8),P(5.5,N),P(0,N)])} fill="rgba(197, 139, 255, 0.10)" />
        {/* Ruang Manajemen & Diskusi */}
        <polygon points={pt([P(5.5,5.8),P(N,5.8),P(N,N),P(5.5,N)])} fill="rgba(61, 220, 151, 0.10)" />

        {/* Floor Grid */}
        {Array.from({length:N-1},(_,i)=>i+1).map(i=>(
          <React.Fragment key={i}>
            <polyline points={pt([P(i,0),P(i,N)])} stroke="#c9cfeb" strokeWidth="0.8" fill="none"/>
            <polyline points={pt([P(0,i),P(N,i)])} stroke="#c9cfeb" strokeWidth="0.8" fill="none"/>
          </React.Fragment>
        ))}

        {/* Room Floor Labels */}
        {[
          [bossLabelPos,     'RUANG BOS (RONI)', '#8c5928'],
          [techLabelPos,     'RUANG TECH & QA',  '#1d4fa3'],
          [creativeLabelPos, 'RUANG KREATIF & MARKETING', '#5d2f9e'],
          [mgmtLabelPos,     'RUANG MANAJEMEN & DISKUSI', '#15734b'],
        ].map(([pos, label, color], idx) => (
          <text key={idx} x={pos[0]} y={pos[1]} textAnchor="middle" fontSize="9.5" fontWeight="800" fill={color} opacity="0.85">
            {label}
          </text>
        ))}

        {/* Right Outer Wall: Windows + Clock + Sign */}
        <g transform={`matrix(1,.5,0,1,${OX},${OY})`}>
          {[70, 310].map(wx=>(
            <g key={wx}>
              <rect x={wx} y="-118" width="90" height="76" fill="#d6ebff" stroke="#fff" strokeWidth="4"/>
              <line x1={wx+45} y1="-118" x2={wx+45} y2="-42" stroke="#fff" strokeWidth="3"/>
              <line x1={wx}    y1="-80"  x2={wx+90} y2="-80" stroke="#fff" strokeWidth="3"/>
            </g>
          ))}
          <circle cx="260" cy="-84" r="15" fill="#fff" stroke="#cfd6ff" strokeWidth="2.5"/>
          <line x1="260" y1="-84" x2={hPos.x2} y2={hPos.y2} stroke="#222" strokeWidth="2" strokeLinecap="round"/>
          <line x1="260" y1="-84" x2={mPos.x2} y2={mPos.y2} stroke="#222" strokeWidth="1.8" strokeLinecap="round"/>
          <rect x="410" y="-102" width="60" height="56" rx="6" fill="#f5b94a"/>
          <text x="440" y="-77"  textAnchor="middle" fontSize="10" fontWeight="800" fill="#1a2166">STUDIO</text>
          <text x="440" y="-60"  textAnchor="middle" fontSize="13" fontWeight="800" fill="#1a2166">RONI</text>
        </g>

        {/* Left Outer Wall: Bookshelf + Board */}
        <g transform={`matrix(1,-.5,0,1,${OX - N * A},${OY + N * B})`}>
          <rect x="20" y="-116" width="84"  height="116" fill="#7a4b2a"/>
          <rect x="25" y="-111" width="74"  height="106" fill="#4a2c18"/>
          {Array.from({length:4},(_,r)=>Array.from({length:6},(_,c)=>(
            <rect key={`${r}-${c}`} x={30+c*11.5} y={-104+r*25+(c%3)*2}
              width="9" height={20-(c%3)*2} fill={COL[(r+c*2)%6]} />
          )))}
          <rect x="145" y="-128" width="220" height="96" rx="7" fill="#f4f5fb"/>
          <text x="255" y="-110" textAnchor="middle" fontSize="11" fontWeight="800" fill="#1a2166">PROYEK &amp; IDE</text>
          {notes.map((t,i)=>{
            const c=i%3,r=Math.floor(i/3);
            return (
              <g key={i}>
                <rect x={158+c*64} y={-100+r*36} width="58" height="30" rx="4" fill={COL[i%6]}/>
                <text x={187+c*64} y={-81+r*36} textAnchor="middle" fontSize="7.5" fontWeight="700" fill="#1a1f4d">
                  {String(t).slice(0,11)}
                </text>
              </g>
            );
          })}
        </g>

        {/* Corner Plant */}
        <IsoBox x={11.1} y={4.7} w={0.4} d={0.4} h={15} c={['#d9936a','#c4825a','#a96c48']}/>
        <circle cx={plantPos[0]}    cy={plantPos[1]}   r="13" fill="#2fae6b"/>
        <circle cx={plantPos[0]-10} cy={plantPos[1]+5} r="9"  fill="#27a05f"/>
        <circle cx={plantPos[0]+10} cy={plantPos[1]+3} r="9"  fill="#3cc47c"/>

        {/* ── Depth-Sorted Scene (Partition Walls + Workstations + Walking Agents) ── */}
        {renderItems.map(item => (
          <React.Fragment key={item.key}>{item.render()}</React.Fragment>
        ))}

        {/* ── Boss Name Pill ── */}
        {(() => {
          const [bx, by] = P(2.52, 1.46, 0);
          const py = by - 92;
          return (
            <g className="pill">
              <rect x={bx - 64} y={py} width={128} height={22} rx={11} fill="#1a1f4d" stroke="#f5b94a" strokeWidth="2" />
              <circle cx={bx - 52} cy={py + 11} r={4} fill="#f5b94a" />
              <text x={bx - 42} y={py + 15} fontSize="11.5" fontWeight="800" fill="#fff">Bos Roni</text>
              <rect x={bx + 8} y={py + 3.5} width={50} height={15} rx={7.5} fill="#f5b94a" />
              <text x={bx + 33} y={py + 14.5} textAnchor="middle" fontSize="10" fontWeight="800" fill="#1a1f4d">BOS</text>
            </g>
          );
        })()}

        {/* ── Employee Name Pills & Speech Bubbles (top layer) ── */}
        {employees.map(a => {
          const id = a.id;
          const info = layout[id];
          if (!info) return null;
          const ws = walkStates[id];
          const wx = ws ? ws.x : info.seatX;
          const wy = ws ? ws.y : info.seatY;
          const [sx, sy] = P(wx, wy, 0);

          const nw  = a.name.length * 6.8;
          const rw  = a.role_title.length * 5.8 + 12;
          const w   = nw + rw + 32;
          const x0  = sx - w / 2;
          const py  = sy - (ws?.walking ? 84 : 92);
          const sc  = ST_COLORS[a.status] || '#f5b94a';

          const bubText = bubbles[id];
          const lines   = wrapText(bubText);
          const bw      = lines.length ? Math.max(...lines.map(l=>l.length))*6.5+20 : 0;
          const bh      = lines.length ? lines.length*15+10 : 0;
          const bx      = Math.min(Math.max(sx-bw/2,6), W-bw-6);
          const by      = py - bh - 8;

          return (
            <g key={`ui-${id}`} className="ag" onClick={() => onSelect(id)}>
              <g className="pill">
                <rect x={x0} y={py} width={w} height={22} rx={11} fill="#0e1445"
                  stroke={selectedId===id?'#f5b94a':'#3a4aa8'}
                  strokeWidth={selectedId===id?2.5:1.5}/>
                <circle cx={x0+11} cy={py+11} r={4} fill={sc}/>
                <text x={x0+20} y={py+15} fontSize="11.5" fontWeight="700" fill="#fff">{a.name}</text>
                <rect x={x0+20+nw+4} y={py+3.5} width={rw} height={15} rx={7.5} fill="#f5b94a"/>
                <text x={x0+20+nw+4+rw/2} y={py+14.5} textAnchor="middle" fontSize="10" fontWeight="700" fill="#1a1f4d">
                  {a.role_title}
                </text>
              </g>

              {lines.length > 0 && (
                <g>
                  <rect x={bx} y={by} width={bw} height={bh} rx={10} fill="#fff"/>
                  <path d={`M${sx-5} ${by+bh-1}l5 8 5-8z`} fill="#fff"/>
                  {lines.map((l, idx) => (
                    <text key={idx} x={bx+bw/2} y={by+16+idx*15}
                      textAnchor="middle" fontSize="11.5" fontWeight="600" fill="#1a1f4d">
                      {l}
                    </text>
                  ))}
                </g>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
