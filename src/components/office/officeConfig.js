/* ═══════════════════════════════════════════════════════════════
   Centralized Configuration, Coordinate System & 3-Floor Layout
   Modern Isometric AI Headquarters — Three-Story Interactive Office
   ═══════════════════════════════════════════════════════════════ */

export const ISO = {
  A: 28,
  B: 14,
  OX: 500,
  OY: 840,
  NX: 12,
  NY: 10,
  W: 1120,
  H: 1280,
  WALL_H: 108,
  SLAB_H: 14,
};

export const FLOOR_Z = {
  1: 0,
  2: 335,
  3: 670,
};

export const STAIR_ANCHOR = {
  entryX: 11.75,
  stairX: 12.25,
  landingX: 13.55,
  y: 5.0,
};

export const ELEVATOR_CONFIG = {
  capacity: 4,
  shaftX: 12.15,
  shaftY: 1.7,
  w: 1.35,
  d: 1.35,
  lobbyX: 11.45,
  lobbyY: 2.38,
  cabSlots: [
    { dx: 0.36, dy: 0.38 },
    { dx: 0.96, dy: 0.38 },
    { dx: 0.36, dy: 0.94 },
    { dx: 0.96, dy: 0.94 },
  ],
  queueSlots: [
    { x: 11.35, y: 1.95 },
    { x: 11.35, y: 2.48 },
    { x: 10.80, y: 1.95 },
    { x: 10.80, y: 2.48 },
    { x: 10.25, y: 2.05 },
    { x: 10.25, y: 2.52 },
  ],
};

/* Project 3D world (x, y, z) on a given floor (or absolute z) to 2D SVG [sx, sy] */
export function P(x, y, z = 0, floor = 1) {
  const baseZ = FLOOR_Z[floor] ?? 0;
  const totalZ = baseZ + z;
  return [
    ISO.OX + (x - y) * ISO.A,
    ISO.OY + (x + y) * ISO.B - totalZ,
  ];
}

/* Project using absolute world Z directly (used for staircases, elevator & cross-floor walking) */
export function PAbs(x, y, absZ = 0) {
  return [
    ISO.OX + (x - y) * ISO.A,
    ISO.OY + (x + y) * ISO.B - absZ,
  ];
}

export function pt(arr) {
  return arr.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
}

/* Unified Design System Palette */
export const PALETTE = {
  warmWhite: ['#f5f2eb', '#e8e2d5', '#d5ccb8'],
  beige:     ['#ece5d6', '#dcd2be', '#c7baa2'],
  woodLight: ['#dfb885', '#c89b62', '#ad8049'],
  woodWarm:  ['#c4864b', '#a66d37', '#875425'],
  woodDark:  ['#8c562e', '#6f4221', '#522f16'],
  navyWall:  ['#2b3773', '#1e2759', '#141b42'],
  navyAccent:['#38468f', '#263270', '#1a2354'],
  softGray:  ['#a3adc7', '#848fad', '#677291'],
  darkMetal: ['#3b4366', '#262d4d', '#171c36'],
  mutedBlue: ['#5b82c9', '#4165a8', '#2d4b85'],
  fabricBlue:['#4f5e9e', '#3a4680', '#293261'],
  fabricTeal:['#3b8c84', '#2a6e67', '#1d524c'],
  fabricWarm:['#b8734d', '#965938', '#754126'],
  cafeWood:  ['#b97c4c', '#985e32', '#744420'],
  cafeCream: ['#f8f0e2', '#eadcc5', '#d4c2a5'],
  carpetBoss:['rgba(196, 134, 75, 0.22)', '#b37840'],
  carpetMgmt:['rgba(61, 220, 151, 0.14)', '#2a9d6f'],
  carpetRecp:['rgba(236, 229, 214, 0.28)', '#b8ad98'],
  carpetConf:['rgba(91, 130, 201, 0.22)', '#3e5e99'],
  carpetCafe:['rgba(214, 138, 72, 0.18)', '#b8734d'],
  amber:     '#f5b94a',
  ok:        '#3ddc97',
  err:       '#ff6b6b',
};

export const ST_COLORS = {
  working: '#3ddc97',
  idle:    '#f5b94a',
  waiting: '#f5b94a',
  resting: '#8892c9',
  error:   '#ff6b6b',
};

export const BOOK_COLORS = ['#e06c75', '#3ddc97', '#4aa8ff', '#f5b94a', '#c58bff', '#e5c07b'];

/* ── Room Hubs & Doorways per Floor ── */
export const ROOM_HUBS = {
  1: {
    executive:  [3.0, 3.2],
    management: [8.6, 3.2],
    reception:  [3.4, 7.6],
    cafe:       [8.8, 7.4],
    stair:      [11.5, 5.0],
    elevator:   [11.2, 2.4],
  },
  2: {
    tech:     [3.4, 3.0],
    creative: [3.4, 7.6],
    research: [9.0, 3.0],
    qa:       [9.0, 7.6],
    stair:    [11.5, 5.0],
    elevator: [11.2, 2.4],
  },
  3: {
    conference:   [3.6, 3.4],
    collab:       [3.6, 7.8],
    presentation: [9.2, 5.0],
    stair:        [11.5, 5.0],
    elevator:     [11.2, 2.4],
  },
};

export const FLOOR_DOORS = {
  1: {
    'executive|management':  [5.6, 2.6],
    'management|executive':  [5.6, 2.6],
    'executive|reception':   [2.8, 5.2],
    'reception|executive':   [2.8, 5.2],
    'management|cafe':       [8.8, 5.2],
    'cafe|management':       [8.8, 5.2],
    'reception|cafe':        [6.2, 7.6],
    'cafe|reception':        [6.2, 7.6],
    'management|stair':      [11.3, 4.6],
    'stair|management':      [11.3, 4.6],
    'cafe|stair':            [11.3, 5.5],
    'stair|cafe':            [11.3, 5.5],
    'management|elevator':   [10.8, 2.4],
    'elevator|management':   [10.8, 2.4],
    'elevator|stair':        [11.4, 3.8],
    'stair|elevator':        [11.4, 3.8],
  },
  2: {
    'tech|research':     [6.4, 2.7],
    'research|tech':     [6.4, 2.7],
    'tech|creative':     [3.2, 5.4],
    'creative|tech':     [3.2, 5.4],
    'research|qa':       [9.2, 5.6],
    'qa|research':       [9.2, 5.6],
    'creative|qa':       [6.4, 7.8],
    'qa|creative':       [6.4, 7.8],
    'research|stair':    [11.3, 4.6],
    'stair|research':    [11.3, 4.6],
    'qa|stair':          [11.3, 5.6],
    'stair|qa':          [11.3, 5.6],
    'research|elevator': [10.8, 2.4],
    'elevator|research': [10.8, 2.4],
    'elevator|stair':    [11.4, 3.8],
    'stair|elevator':    [11.4, 3.8],
  },
  3: {
    'conference|presentation':   [6.8, 3.4],
    'presentation|conference':   [6.8, 3.4],
    'conference|collab':         [3.4, 6.2],
    'collab|conference':         [3.4, 6.2],
    'collab|presentation':       [6.8, 7.8],
    'presentation|collab':       [6.8, 7.8],
    'presentation|stair':        [11.3, 5.0],
    'stair|presentation':        [11.3, 5.0],
    'presentation|elevator':     [10.8, 2.4],
    'elevator|presentation':     [10.8, 2.4],
    'elevator|stair':            [11.4, 3.8],
    'stair|elevator':            [11.4, 3.8],
  },
};

/* ── Structured Workstation Builder (guarantees desk/chair/monitor/keyboard/mouse/agent alignment) ── */
function makeWorkstation({ id, floor, room, x, y, variant, facing = '+y' }) {
  const dw = 1.50;
  const dd = 0.84;
  const cx = x + dw / 2;
  // Agent sits on the -y side of the desk facing +y (toward monitor at y+0.52)
  const seatX = cx;
  const seatY = y - 0.34;
  return {
    id,
    furnitureId: `desk-${id}`,
    floor,
    room,
    variant,
    x,
    y,
    w: dw,
    d: dd,
    facing,
    chair: { x: seatX, y: seatY },
    seat: { x: seatX, y: seatY },
    deskY: y,
    monitor: { x: cx, y: y + 0.54, z: 24 },
    keyboard: { x: cx - 0.22, y: y + 0.14, w: 0.44, d: 0.14 },
    mouse: { x: cx + 0.28, y: y + 0.16, w: 0.08, d: 0.11 },
    workArea: { x1: x - 0.2, y1: y - 0.65, x2: x + dw + 0.2, y2: y + dd + 0.2 },
  };
}

/* ── Workstation Slots per Room (with extra overflow capacity so agents never collide) ── */
export const WORKSTATION_SLOTS = {
  management: [
    makeWorkstation({ id: 'mgmt-1', floor: 1, room: 'management', x: 6.3, y: 1.35, variant: 'manager' }),
    makeWorkstation({ id: 'mgmt-2', floor: 1, room: 'management', x: 8.6, y: 1.35, variant: 'manager' }),
    makeWorkstation({ id: 'mgmt-3', floor: 1, room: 'management', x: 6.3, y: 3.35, variant: 'manager' }),
    makeWorkstation({ id: 'mgmt-4', floor: 1, room: 'management', x: 8.6, y: 3.35, variant: 'manager' }),
  ],
  tech: [
    makeWorkstation({ id: 'tech-1', floor: 2, room: 'tech', x: 1.0, y: 1.2, variant: 'dev' }),
    makeWorkstation({ id: 'tech-2', floor: 2, room: 'tech', x: 3.3, y: 1.2, variant: 'backend' }),
    makeWorkstation({ id: 'tech-3', floor: 2, room: 'tech', x: 1.0, y: 3.2, variant: 'frontend' }),
    makeWorkstation({ id: 'tech-4', floor: 2, room: 'tech', x: 3.3, y: 3.2, variant: 'devops' }),
  ],
  creative: [
    makeWorkstation({ id: 'cre-1', floor: 2, room: 'creative', x: 1.0, y: 6.2, variant: 'design' }),
    makeWorkstation({ id: 'cre-2', floor: 2, room: 'creative', x: 3.4, y: 6.2, variant: 'design' }),
    makeWorkstation({ id: 'cre-3', floor: 2, room: 'creative', x: 1.0, y: 8.1, variant: 'design' }),
  ],
  research: [
    makeWorkstation({ id: 'res-1', floor: 2, room: 'research', x: 7.0, y: 1.25, variant: 'research' }),
    makeWorkstation({ id: 'res-2', floor: 2, room: 'research', x: 9.0, y: 1.25, variant: 'research' }),
    makeWorkstation({ id: 'res-3', floor: 2, room: 'research', x: 7.0, y: 3.30, variant: 'research' }),
  ],
  qa: [
    makeWorkstation({ id: 'qa-1', floor: 2, room: 'qa', x: 7.1, y: 6.5, variant: 'qa' }),
    makeWorkstation({ id: 'qa-2', floor: 2, room: 'qa', x: 9.3, y: 6.5, variant: 'qa' }),
    makeWorkstation({ id: 'qa-3', floor: 2, room: 'qa', x: 7.1, y: 8.3, variant: 'qa' }),
  ],
};

/* ── Floor 3 Main Conference Room Seats (around oval table centered at x=3.5, y=3.1) ── */
export const MEETING_SEATS = [
  { seatX: 2.3, seatY: 1.9, facing: '+y', targetX: 2.4, targetY: 2.45 },
  { seatX: 3.5, seatY: 1.8, facing: '+y', targetX: 3.5, targetY: 2.35 },
  { seatX: 4.7, seatY: 1.9, facing: '+y', targetX: 4.6, targetY: 2.45 },
  { seatX: 5.3, seatY: 3.1, facing: '-x', targetX: 4.8, targetY: 3.1 },
  { seatX: 4.7, seatY: 4.2, facing: '-y', targetX: 4.6, targetY: 3.7 },
  { seatX: 3.5, seatY: 4.4, facing: '-y', targetX: 3.5, targetY: 3.85 },
  { seatX: 2.3, seatY: 4.2, facing: '-y', targetX: 2.4, targetY: 3.7 },
  { seatX: 1.7, seatY: 3.1, facing: '+x', targetX: 2.2, targetY: 3.1 },
];

/* ── Floor 1 Office Cafe Seats (two cafe tables + lounge sofa) ── */
export const CAFE_SEATS = [
  { id: 'cafe-t1-l', seatX: 7.15, seatY: 8.15, facing: '+x', targetX: 7.65, targetY: 8.15 },
  { id: 'cafe-t1-r', seatX: 8.45, seatY: 8.15, facing: '-x', targetX: 7.95, targetY: 8.15 },
  { id: 'cafe-t2-l', seatX: 9.65, seatY: 8.15, facing: '+x', targetX: 10.15, targetY: 8.15 },
  { id: 'cafe-t2-r', seatX: 10.95, seatY: 8.15, facing: '-x', targetX: 10.45, targetY: 8.15 },
  { id: 'cafe-sofa-1', seatX: 7.05, seatY: 9.20, facing: '-y', targetX: 7.05, targetY: 8.65, isSofa: true },
];

/* ── Role-Based Ecosystem Activity Targets (spatial POIs) ── */
export const ROLE_ACTIVITIES = {
  management: [
    { floor: 1, room: 'management', x: 10.6, y: 1.3, label: 'Memeriksa Kanban' },
    { floor: 1, room: 'executive',  x: 3.4,  y: 2.9, label: 'Laporan ke Bos' },
    { floor: 3, room: 'presentation', x: 8.8, y: 2.2, label: 'Cek Roadmap' },
  ],
  tech: [
    { floor: 2, room: 'tech', x: 4.9, y: 0.9, label: 'Cek Server Rack' },
    { floor: 2, room: 'tech', x: 5.0, y: 3.8, label: 'Review Arsitektur' },
  ],
  creative: [
    { floor: 2, room: 'creative', x: 5.0, y: 6.4, label: 'Review Moodboard UI/UX' },
    { floor: 3, room: 'collab',   x: 2.4, y: 7.6, label: 'Cari Ide di Lounge' },
  ],
  research: [
    { floor: 2, room: 'research', x: 10.5, y: 3.3, label: 'Analisis Grafik Data' },
    { floor: 1, room: 'management', x: 10.5, y: 1.5, label: 'Sinkronisasi Laporan' },
  ],
  qa: [
    { floor: 2, room: 'qa', x: 10.5, y: 7.0, label: 'Periksa QA Bug Board' },
    { floor: 2, room: 'tech', x: 4.5, y: 2.6, label: 'Diskusi Bug ke Dev' },
  ],
};

/* Map employee to floor + room based on role/department */
export function getEmployeeAssignment(emp) {
  const role = `${emp.role_title || ''} ${emp.department || ''} ${emp.slug || ''}`.toLowerCase();
  if (Number(emp.is_manager) === 1 || /manager|lead|manajemen|coord|hr|admin/.test(role)) {
    return { floor: 1, room: 'management' };
  }
  if (/qa|quality|test|bug/.test(role)) {
    return { floor: 2, room: 'qa' };
  }
  if (/research|riset|data|analys|scientist/.test(role)) {
    return { floor: 2, room: 'research' };
  }
  if (/design|ui|ux|kreatif|creative|market|growth|content|writing/.test(role)) {
    return { floor: 2, room: 'creative' };
  }
  if (/engineer|program|dev|tech|backend|frontend|devops|database|ai/.test(role)) {
    return { floor: 2, room: 'tech' };
  }
  return { floor: 2, room: 'tech' };
}

/* Build intra-floor waypoint path [{ x, y, absZ }] */
export function buildSameFloorPath(floor, fromRoom, toRoom, targetXY) {
  const z = FLOOR_Z[floor];
  if (fromRoom === toRoom) return [{ x: targetXY[0], y: targetXY[1], absZ: z }];

  const doors = FLOOR_DOORS[floor] || {};
  const hubs = ROOM_HUBS[floor] || {};
  const direct = doors[`${fromRoom}|${toRoom}`];
  if (direct) {
    return [
      { x: direct[0], y: direct[1], absZ: z },
      { x: targetXY[0], y: targetXY[1], absZ: z },
    ];
  }

  // Find a 1-hop intermediate room on the same floor
  for (const midRoom of Object.keys(hubs)) {
    if (midRoom === fromRoom || midRoom === toRoom) continue;
    const d1 = doors[`${fromRoom}|${midRoom}`];
    const d2 = doors[`${midRoom}|${toRoom}`];
    if (d1 && d2) {
      return [
        { x: d1[0], y: d1[1], absZ: z },
        { x: hubs[midRoom][0], y: hubs[midRoom][1], absZ: z },
        { x: d2[0], y: d2[1], absZ: z },
        { x: targetXY[0], y: targetXY[1], absZ: z },
      ];
    }
  }

  // 2-hop BFS fallback so every room on a floor can always reach elevator/stair
  const visited = new Set([fromRoom]);
  const queue = [[fromRoom, []]];
  while (queue.length) {
    const [cur, path] = queue.shift();
    for (const nextRoom of Object.keys(hubs)) {
      if (visited.has(nextRoom)) continue;
      const door = doors[`${cur}|${nextRoom}`];
      if (!door) continue;
      const nextPath = [...path, { door, hub: hubs[nextRoom], room: nextRoom }];
      if (nextRoom === toRoom) {
        const pts = [];
        nextPath.forEach((step, idx) => {
          pts.push({ x: step.door[0], y: step.door[1], absZ: z });
          if (idx < nextPath.length - 1) {
            pts.push({ x: step.hub[0], y: step.hub[1], absZ: z });
          }
        });
        pts.push({ x: targetXY[0], y: targetXY[1], absZ: z });
        return pts;
      }
      visited.add(nextRoom);
      queue.push([nextRoom, nextPath]);
    }
  }

  return [{ x: targetXY[0], y: targetXY[1], absZ: z }];
}

/* Build full 3D waypoint path across floors using the right-side staircase (never teleports) */
export function build3DPath(fromFloor, fromRoom, toFloor, toRoom, targetXY) {
  if (fromFloor === toFloor) {
    return buildSameFloorPath(fromFloor, fromRoom, toRoom, targetXY);
  }

  const waypoints = [];
  // 1. Walk to stair entry on starting floor
  const toStair = buildSameFloorPath(fromFloor, fromRoom, 'stair', [STAIR_ANCHOR.entryX, STAIR_ANCHOR.y]);
  waypoints.push(...toStair);

  // 2. Step-by-step staircase traversal (floor by floor)
  const dir = toFloor > fromFloor ? 1 : -1;
  let curFloor = fromFloor;
  while (curFloor !== toFloor) {
    const nextFloor = curFloor + dir;
    const zStart = FLOOR_Z[curFloor];
    const zEnd = FLOOR_Z[nextFloor];
    const zMid = (zStart + zEnd) / 2;

    waypoints.push({ x: STAIR_ANCHOR.stairX, y: STAIR_ANCHOR.y, absZ: zStart });
    waypoints.push({ x: STAIR_ANCHOR.landingX, y: STAIR_ANCHOR.y, absZ: zMid });
    waypoints.push({ x: STAIR_ANCHOR.stairX, y: STAIR_ANCHOR.y, absZ: zEnd });
    curFloor = nextFloor;
  }

  // 3. Exit stair onto target floor & route to target room
  waypoints.push({ x: STAIR_ANCHOR.entryX, y: STAIR_ANCHOR.y, absZ: FLOOR_Z[toFloor] });
  const fromStair = buildSameFloorPath(toFloor, 'stair', toRoom, targetXY);
  waypoints.push(...fromStair);

  return waypoints;
}
