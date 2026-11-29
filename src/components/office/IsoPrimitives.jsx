import React from 'react';
import { ISO, P, pt, PALETTE, BOOK_COLORS } from './officeConfig';

/* ── Isometric 3D Box ── */
export function IsoBox({ x, y, w, d, h, c, z0 = 0, floor = 1, stroke = null }) {
  const st = stroke ? { stroke, strokeWidth: 0.6 } : {};
  return (
    <g>
      <polygon points={pt([P(x + w, y, z0, floor), P(x + w, y + d, z0, floor), P(x + w, y + d, h, floor), P(x + w, y, h, floor)])} fill={c[2]} {...st} />
      <polygon points={pt([P(x, y + d, z0, floor), P(x + w, y + d, z0, floor), P(x + w, y + d, h, floor), P(x, y + d, h, floor)])} fill={c[1]} {...st} />
      <polygon points={pt([P(x, y, h, floor), P(x + w, y, h, floor), P(x + w, y + d, h, floor), P(x, y + d, h, floor)])} fill={c[0]} {...st} />
    </g>
  );
}

/* ── Flat Isometric Carpet / Rug ── */
export const Carpet = React.memo(function Carpet({ x, y, w, d, fill, border, floor = 1, z = 0.4 }) {
  return (
    <polygon
      points={pt([P(x, y, z, floor), P(x + w, y, z, floor), P(x + w, y + d, z, floor), P(x, y + d, z, floor)])}
      fill={fill}
      stroke={border || 'rgba(255,255,255,0.22)'}
      strokeWidth="1.2"
    />
  );
});

/* ── Partition Wall with Glass Top & Frame ── */
export const PartitionWall = React.memo(function PartitionWall({ x, y, w, d, floor = 1, glassH = 44 }) {
  return (
    <g>
      <IsoBox x={x} y={y} w={w} d={d} h={26} z0={0} floor={floor} c={['#4c5899', '#323c78', '#222959']} />
      <polygon
        points={pt([P(x, y, glassH, floor), P(x + w, y, glassH, floor), P(x + w, y + d, glassH, floor), P(x, y + d, glassH, floor)])}
        fill="rgba(182, 218, 255, 0.38)"
      />
      <polygon
        points={pt([P(x, y + d, 26, floor), P(x + w, y + d, 26, floor), P(x + w, y + d, glassH, floor), P(x, y + d, glassH, floor)])}
        fill="rgba(145, 198, 255, 0.24)"
        stroke="rgba(210, 232, 255, 0.55)"
        strokeWidth="0.8"
      />
      <polygon
        points={pt([P(x + w, y, 26, floor), P(x + w, y + d, 26, floor), P(x + w, y + d, glassH, floor), P(x + w, y, glassH, floor)])}
        fill="rgba(120, 178, 245, 0.2)"
        stroke="rgba(210, 232, 255, 0.48)"
        strokeWidth="0.8"
      />
    </g>
  );
});

/* ── Indoor Plant (sm / md / lg) ── */
export const OfficePlant = React.memo(function OfficePlant({ x, y, size = 'md', floor = 1, z0 = 0 }) {
  const scale = size === 'lg' ? 1.25 : size === 'sm' ? 0.65 : 0.95;
  const potW = 0.34 * scale;
  const potH = 12 * scale;
  const top = P(x + potW / 2, y + potW / 2, z0 + potH + 10 * scale, floor);
  const r = 10 * scale;

  return (
    <g>
      <IsoBox x={x} y={y} w={potW} d={potW} h={z0 + potH} z0={z0} floor={floor} c={['#d9936a', '#c4825a', '#a16642']} />
      <line x1={top[0]} y1={top[1] + 8 * scale} x2={top[0]} y2={top[1]} stroke="#5e432c" strokeWidth={2.2 * scale} />
      <circle cx={top[0] - r * 0.65} cy={top[1] + r * 0.28} r={r * 0.72} fill="#238758" />
      <circle cx={top[0] + r * 0.65} cy={top[1] + r * 0.22} r={r * 0.72} fill="#35b376" />
      <circle cx={top[0]} cy={top[1] - r * 0.15} r={r * 0.9} fill="#2ea86f" />
      <circle cx={top[0] - r * 0.2} cy={top[1] - r * 0.45} r={r * 0.55} fill="#44c486" />
    </g>
  );
});

/* ── Standing Floor Lamp ── */
export const FloorLamp = React.memo(function FloorLamp({ x, y, floor = 1 }) {
  const base = P(x, y, 1, floor);
  const poleTop = P(x, y, 42, floor);
  return (
    <g>
      <ellipse cx={base[0]} cy={base[1]} rx={6} ry={3} fill="#2a3159" />
      <line x1={base[0]} y1={base[1]} x2={poleTop[0]} y2={poleTop[1]} stroke="#525d8f" strokeWidth="2.2" />
      <polygon
        points={`${poleTop[0] - 8},${poleTop[1] + 2} ${poleTop[0] + 8},${poleTop[1] + 2} ${poleTop[0] + 5},${poleTop[1] - 9} ${poleTop[0] - 5},${poleTop[1] - 9}`}
        fill="#ffd98a"
        stroke="#d49e3d"
        strokeWidth="0.9"
      />
      <ellipse cx={poleTop[0]} cy={poleTop[1] + 5} rx={11} ry={5} fill="rgba(255, 217, 138, 0.18)" />
    </g>
  );
});

/* ── Pendant / Ceiling Lamp ── */
export const PendantLamp = React.memo(function PendantLamp({ x, y, z = 82, floor = 1 }) {
  const top = P(x, y, z + 18, floor);
  const bulb = P(x, y, z, floor);
  return (
    <g>
      <line x1={top[0]} y1={top[1]} x2={bulb[0]} y2={bulb[1]} stroke="#3c4678" strokeWidth="1.4" />
      <path d={`M${bulb[0] - 8},${bulb[1]} Q${bulb[0]},${bulb[1] - 9} ${bulb[0] + 8},${bulb[1]} Z`} fill="#f5b94a" />
      <ellipse cx={bulb[0]} cy={bulb[1] + 2} rx={9} ry={4} fill="rgba(255, 224, 150, 0.28)" />
    </g>
  );
});

/* ── Whiteboard / Kanban / Strategy Board (on floor) ── */
export const FloorWhiteboard = React.memo(function FloorWhiteboard({ x, y, w = 1.6, title = 'BOARD', items = [], floor = 1, vertical = false }) {
  const d = vertical ? w : 0.12;
  const bw = vertical ? 0.12 : w;
  return (
    <g>
      {/* Stand legs */}
      <IsoBox x={x + 0.08} y={y + 0.02} w={0.07} d={0.07} h={14} z0={0} floor={floor} c={PALETTE.darkMetal} />
      <IsoBox x={x + (vertical ? 0.02 : w - 0.15)} y={y + (vertical ? w - 0.15 : 0.02)} w={0.07} d={0.07} h={14} z0={0} floor={floor} c={PALETTE.darkMetal} />
      {/* Board frame */}
      <IsoBox x={x} y={y} w={bw} d={d} h={46} z0={14} floor={floor} c={['#f8f9fc', '#e2e6f3', '#cbd2e6']} stroke="#7884b0" />
      {/* Sticky note accents */}
      {items.slice(0, 4).map((col, idx) => {
        const px = vertical ? x + 0.13 : x + 0.2 + idx * 0.32;
        const py = vertical ? y + 0.2 + idx * 0.32 : y + 0.13;
        const p = P(px, py, 33 - (idx % 2) * 8, floor);
        return <rect key={idx} x={p[0] - 4} y={p[1] - 3} width="8" height="6" rx="1" fill={col || BOOK_COLORS[idx % BOOK_COLORS.length]} />;
      })}
      {title && (() => {
        const tp = P(x + bw / 2, y + d / 2, 48, floor);
        return (
          <text x={tp[0]} y={tp[1]} textAnchor="middle" fontSize="6.8" fontWeight="800" fill="#2b3773">
            {title}
          </text>
        );
      })()}
    </g>
  );
});

/* ── Floor Slab, Outer Walls, Windows, Structural Pillars & Room Zones ── */
export const FloorShell = React.memo(function FloorShell({
  floor,
  floorTitle,
  zones = [],
  windowsRight = [50, 175],
  windowsLeft = [45, 165],
  rightWallExtras = null,
  leftWallExtras = null,
}) {
  const { NX, NY, WALL_H, SLAB_H, A, B } = ISO;
  const origin = P(0, 0, 0, floor);
  const leftOrigin = P(0, NY, 0, floor);

  return (
    <g>
      {/* Slab thickness (bottom bevel) */}
      <polygon
        points={pt([P(0, NY, 0, floor), P(NX, NY, 0, floor), P(NX, NY, -SLAB_H, floor), P(0, NY, -SLAB_H, floor)])}
        fill="#7f89bf"
      />
      <polygon
        points={pt([P(NX, 0, 0, floor), P(NX, NY, 0, floor), P(NX, NY, -SLAB_H, floor), P(NX, 0, -SLAB_H, floor)])}
        fill="#626ca6"
      />

      {/* Left & Right Back Outer Walls */}
      <polygon
        points={pt([P(0, 0, 0, floor), P(0, NY, 0, floor), P(0, NY, WALL_H, floor), P(0, 0, WALL_H, floor)])}
        fill="#1a245e"
      />
      <polygon
        points={pt([P(0, 0, 0, floor), P(NX, 0, 0, floor), P(NX, 0, WALL_H, floor), P(0, 0, WALL_H, floor)])}
        fill="#27398a"
      />

      {/* Baseboard / Skirting */}
      <polyline points={pt([P(0, NY, 4, floor), P(0, 0, 4, floor), P(NX, 0, 4, floor)])} stroke="#4b5db0" strokeWidth="2.5" fill="none" />

      {/* Floor Surface */}
      <polygon points={pt([P(0, 0, 0, floor), P(NX, 0, 0, floor), P(NX, NY, 0, floor), P(0, NY, 0, floor)])} fill="#e8e4da" />

      {/* Room Zone Tints */}
      {zones.map((z, idx) => (
        <polygon
          key={idx}
          points={pt([
            P(z.x, z.y, 0.1, floor),
            P(z.x + z.w, z.y, 0.1, floor),
            P(z.x + z.w, z.y + z.d, 0.1, floor),
            P(z.x, z.y + z.d, 0.1, floor),
          ])}
          fill={z.fill}
        />
      ))}

      {/* Subtle Architectural Floor Grid */}
      {Array.from({ length: NX - 1 }, (_, i) => i + 1).map((i) => (
        <polyline key={`gx-${i}`} points={pt([P(i, 0, 0.2, floor), P(i, NY, 0.2, floor)])} stroke="rgba(130, 140, 175, 0.24)" strokeWidth="0.7" fill="none" />
      ))}
      {Array.from({ length: NY - 1 }, (_, i) => i + 1).map((i) => (
        <polyline key={`gy-${i}`} points={pt([P(0, i, 0.2, floor), P(NX, i, 0.2, floor)])} stroke="rgba(130, 140, 175, 0.24)" strokeWidth="0.7" fill="none" />
      ))}

      {/* Floor Outer Border */}
      <polygon
        points={pt([P(0, 0, 0.3, floor), P(NX, 0, 0.3, floor), P(NX, NY, 0.3, floor), P(0, NY, 0.3, floor)])}
        fill="none"
        stroke="#9aa3cc"
        strokeWidth="1.2"
      />

      {/* Right Back Wall (x-axis) with Windows & Extras */}
      <g transform={`matrix(1, ${B / A}, 0, 1, ${origin[0]}, ${origin[1]})`}>
        {windowsRight.map((wx) => (
          <g key={wx}>
            <rect x={wx} y={-92} width={68} height={56} rx={2} fill="#cbe5ff" stroke="#f4f2ec" strokeWidth="3" />
            <line x1={wx + 34} y1={-92} x2={wx + 34} y2={-36} stroke="#f4f2ec" strokeWidth="2.2" />
            <line x1={wx} y1={-64} x2={wx + 68} y2={-64} stroke="#f4f2ec" strokeWidth="2.2" />
            {/* Subtle Venetian blind lines at top */}
            <line x1={wx + 2} y1={-85} x2={wx + 66} y2={-85} stroke="rgba(255,255,255,0.55)" strokeWidth="1.2" />
            <line x1={wx + 2} y1={-79} x2={wx + 66} y2={-79} stroke="rgba(255,255,255,0.45)" strokeWidth="1.2" />
          </g>
        ))}
        {/* AC Indoor Unit */}
        <rect x={255} y={-96} width={44} height={14} rx={3} fill="#f4f2ec" stroke="#b5bedb" strokeWidth="1" />
        <line x1={260} y1={-86} x2={294} y2={-86} stroke="#7884b0" strokeWidth="1.5" />
        {rightWallExtras}
      </g>

      {/* Left Back Wall (y-axis) with Windows & Extras */}
      <g transform={`matrix(1, ${-B / A}, 0, 1, ${leftOrigin[0]}, ${leftOrigin[1]})`}>
        {windowsLeft.map((wx) => (
          <g key={wx}>
            <rect x={wx} y={-92} width={58} height={54} rx={2} fill="#bfe0ff" stroke="#e8e2d5" strokeWidth="2.8" />
            <line x1={wx + 29} y1={-92} x2={wx + 29} y2={-38} stroke="#e8e2d5" strokeWidth="2" />
            <line x1={wx} y1={-65} x2={wx + 58} y2={-65} stroke="#e8e2d5" strokeWidth="2" />
          </g>
        ))}
        {leftWallExtras}
      </g>

      {/* Structural Corner Pillars */}
      <IsoBox x={0} y={0} w={0.28} d={0.28} h={WALL_H + 4} z0={0} floor={floor} c={['#4f5e9e', '#323d75', '#212954']} />
      <IsoBox x={NX - 0.28} y={0} w={0.28} d={0.28} h={WALL_H + 4} z0={0} floor={floor} c={['#4f5e9e', '#323d75', '#212954']} />
      <IsoBox x={0} y={NY - 0.28} w={0.28} d={0.28} h={WALL_H + 4} z0={0} floor={floor} c={['#4f5e9e', '#323d75', '#212954']} />

      {/* Floor Sign Badge on Front-Left Corner */}
      {(() => {
        const bp = P(0.4, NY + 0.55, 4, floor);
        const badgeW = Math.max(128, floorTitle.length * 6.4 + 22);
        return (
          <g>
            <rect x={bp[0] - badgeW / 2} y={bp[1] - 9} width={badgeW} height={18} rx={9} fill="#18224f" stroke="#f5b94a" strokeWidth="1.2" />
            <text x={bp[0]} y={bp[1] + 3.5} textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#f5f2ec">
              {floorTitle}
            </text>
          </g>
        );
      })()}
    </g>
  );
});
