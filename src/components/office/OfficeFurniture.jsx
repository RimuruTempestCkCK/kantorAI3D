import React from 'react';
import { P, pt, PALETTE, BOOK_COLORS, CAFE_SEATS } from './officeConfig';
import { IsoBox, OfficePlant, FloorLamp } from './IsoPrimitives';
import { SeatedAgent } from './OfficeAgents';

/* ── Ergonomic / Executive / Meeting / Cafe Chair (supports 4-direction facing) ── */
export function OfficeChair({ cx, cy, floor = 1, variant = 'ergo', facing = '+y', renderBackrestOnly = false, skipBackrest = false }) {
  const baseCenter = P(cx, cy, 1, floor);
  const poleTop = P(cx, cy, 12, floor);
  const casters = [
    P(cx - 0.18, cy - 0.16, 1, floor),
    P(cx + 0.18, cy - 0.16, 1, floor),
    P(cx - 0.18, cy + 0.16, 1, floor),
    P(cx + 0.18, cy + 0.16, 1, floor),
  ];

  const colors = variant === 'boss'
    ? ['#8c4b2a', '#68361c', '#472310']
    : variant === 'meeting'
      ? ['#4165a8', '#2d4b85', '#1e3461']
      : variant === 'cafe'
        ? ['#b8734d', '#965938', '#754126']
        : ['#4c5491', '#343b70', '#232854'];

  const backH = variant === 'boss' ? 39 : variant === 'cafe' ? 31 : 35;

  // Backrest geometry depends on facing direction (placed on the opposite side of facing)
  const backrest = (() => {
    if (facing === '-y') return <IsoBox x={cx - 0.21} y={cy + 0.15} w={0.42} d={0.07} h={backH} z0={14} floor={floor} c={colors} />;
    if (facing === '+x') return <IsoBox x={cx - 0.22} y={cy - 0.21} w={0.07} d={0.42} h={backH} z0={14} floor={floor} c={colors} />;
    if (facing === '-x') return <IsoBox x={cx + 0.15} y={cy - 0.21} w={0.07} d={0.42} h={backH} z0={14} floor={floor} c={colors} />;
    return <IsoBox x={cx - 0.21} y={cy - 0.22} w={0.42} d={0.07} h={backH} z0={14} floor={floor} c={colors} />;
  })();

  if (renderBackrestOnly) return backrest;

  const isXAxis = facing === '+x' || facing === '-x';

  return (
    <g>
      {casters.map((cPos, idx) => (
        <g key={idx}>
          <line x1={baseCenter[0]} y1={baseCenter[1] - 1.5} x2={cPos[0]} y2={cPos[1]} stroke="#1e244d" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx={cPos[0]} cy={cPos[1]} r="1.6" fill="#0d1130" />
        </g>
      ))}
      <line x1={baseCenter[0]} y1={baseCenter[1] - 1.5} x2={poleTop[0]} y2={poleTop[1]} stroke="#2c3366" strokeWidth="3.6" strokeLinecap="round" />
      {!skipBackrest && backrest}
      <IsoBox
        x={cx - (isXAxis ? 0.19 : 0.23)}
        y={cy - (isXAxis ? 0.23 : 0.19)}
        w={isXAxis ? 0.38 : 0.46}
        d={isXAxis ? 0.46 : 0.38}
        h={14}
        z0={10}
        floor={floor}
        c={colors}
      />
      {variant !== 'cafe' && (
        isXAxis ? (
          <>
            <IsoBox x={cx - 0.11} y={cy - 0.25} w={0.25} d={0.04} h={19} z0={14} floor={floor} c={['#3a4172', '#262c58', '#1a1f42']} />
            <IsoBox x={cx - 0.11} y={cy + 0.21} w={0.25} d={0.04} h={19} z0={14} floor={floor} c={['#3a4172', '#262c58', '#1a1f42']} />
          </>
        ) : (
          <>
            <IsoBox x={cx - 0.25} y={cy - 0.11} w={0.04} d={0.25} h={19} z0={14} floor={floor} c={['#3a4172', '#262c58', '#1a1f42']} />
            <IsoBox x={cx + 0.21} y={cy - 0.11} w={0.04} d={0.25} h={19} z0={14} floor={floor} c={['#3a4172', '#262c58', '#1a1f42']} />
          </>
        )
      )}
    </g>
  );
}

/* ── Small Desk Props: Lamp, Mug, Trash Bin ── */
function DeskLamp({ x, y, z0 = 22, floor = 1 }) {
  const base = P(x, y, z0, floor);
  const elbow = P(x - 0.04, y + 0.02, z0 + 9, floor);
  const head = P(x + 0.05, y + 0.06, z0 + 11, floor);
  return (
    <g>
      <ellipse cx={base[0]} cy={base[1]} rx={3.2} ry={1.6} fill="#262d4d" />
      <polyline points={`${base[0]},${base[1]} ${elbow[0]},${elbow[1]} ${head[0]},${head[1]}`} fill="none" stroke="#5a6482" strokeWidth="1.4" />
      <ellipse cx={head[0]} cy={head[1]} rx={3.5} ry={2} fill="#ffd98a" stroke="#c89b62" strokeWidth="0.6" />
    </g>
  );
}

function CoffeeMug({ x, y, z0 = 22, floor = 1, color = '#f5f2eb' }) {
  const p = P(x, y, z0, floor);
  return (
    <g>
      <rect x={p[0] - 2.2} y={p[1] - 3.6} width="4.4" height="4" rx="1" fill={color} stroke="#9aa3cc" strokeWidth="0.4" />
      <ellipse cx={p[0]} cy={p[1] - 3.6} rx="2.2" ry="0.9" fill="#6f4221" />
    </g>
  );
}

function TrashBin({ x, y, floor = 1 }) {
  return <IsoBox x={x} y={y} w={0.22} d={0.22} h={10} z0={0} floor={floor} c={['#5a6482', '#3b4366', '#262d4d']} />;
}

/* ── Executive Desk Set (Floor 1 Boss Office) ── */
export function ExecutiveDeskSet({ emp, x = 1.6, y = 1.6, floor = 1, time = 0, onSelect }) {
  const dw = 1.95;
  const dd = 0.95;
  const cx = x + dw / 2;
  const cy = y - 0.34;
  const t = time * 0.001;
  const screenPulse = 0.18 + 0.12 * Math.sin(t * 3.8);

  return (
    <g className="ag" onClick={onSelect}>
      {/* Executive Chair & Seated Boss (behind desk) */}
      <OfficeChair cx={cx} cy={cy} floor={floor} variant="boss" facing="+y" />
      <SeatedAgent emp={emp} cx={cx} cy={cy} deskY={y} floor={floor} time={time} isBoss={true} facing="+y" />

      {/* Executive Wood Desk with Drawer Pedestals */}
      <IsoBox x={x} y={y} w={0.42} d={dd - 0.04} h={19} z0={0} floor={floor} c={PALETTE.woodDark} />
      <IsoBox x={x + dw - 0.42} y={y} w={0.42} d={dd - 0.04} h={19} z0={0} floor={floor} c={PALETTE.woodDark} />
      <IsoBox x={x} y={y} w={dw} d={dd} h={22.5} z0={19} floor={floor} c={PALETTE.woodWarm} />

      {/* Screen glow */}
      <polygon
        points={pt([P(x + 0.45, y + 0.2, 22.7, floor), P(x + 1.45, y + 0.2, 22.7, floor), P(x + 1.45, y + 0.55, 22.7, floor), P(x + 0.45, y + 0.55, 22.7, floor)])}
        fill={`rgba(245, 185, 74, ${screenPulse.toFixed(2)})`}
      />

      {/* Keyboard, Mouse, Laptop, Document Organizer, Phone, Lamp, Mug */}
      <IsoBox x={cx - 0.24} y={y + 0.14} w={0.48} d={0.16} h={23.7} z0={22.5} floor={floor} c={PALETTE.darkMetal} />
      <IsoBox x={cx + 0.30} y={y + 0.16} w={0.09} d={0.12} h={23.7} z0={22.5} floor={floor} c={PALETTE.darkMetal} />
      <IsoBox x={x + 0.18} y={y + 0.22} w={0.34} d={0.24} h={23.7} z0={22.5} floor={floor} c={PALETTE.softGray} />
      <IsoBox x={x + 0.18} y={y + 0.44} w={0.34} d={0.05} h={31.5} z0={23.5} floor={floor} c={['#4aa8ff', '#2b3773', '#1a224d']} />
      <IsoBox x={x + 1.48} y={y + 0.18} w={0.28} d={0.24} h={26.5} z0={22.5} floor={floor} c={PALETTE.warmWhite} />
      <IsoBox x={x + 1.50} y={y + 0.52} w={0.20} d={0.14} h={25.5} z0={22.5} floor={floor} c={['#f5b94a', '#d49e3d', '#a67a29']} />
      <IsoBox x={x + 0.18} y={y + 0.62} w={0.20} d={0.16} h={25.5} z0={22.5} floor={floor} c={PALETTE.darkMetal} />
      <DeskLamp x={x + 1.72} y={y + 0.68} z0={22.5} floor={floor} />
      <CoffeeMug x={x + 0.58} y={y + 0.16} z0={22.5} floor={floor} color="#f5b94a" />
      <TrashBin x={x + dw + 0.08} y={y + 0.12} floor={floor} />

      {/* Ultrawide Monitor (lowered slightly so Boss head & shoulders stay clearly visible) */}
      <IsoBox x={cx - 0.06} y={y + 0.56} w={0.12} d={0.08} h={27} z0={22.5} floor={floor} c={PALETTE.darkMetal} />
      <IsoBox x={cx - 0.44} y={y + 0.56} w={0.88} d={0.06} h={39} z0={27} floor={floor} c={['#4f73b8', '#1e2759', '#141b42']} />

      {/* Visitor Chairs & Guest Side Table in front of desk (render after desk) */}
      <IsoBox x={x + 0.25} y={y + 1.35} w={0.42} d={0.38} h={13} z0={0} floor={floor} c={PALETTE.fabricWarm} />
      <IsoBox x={x + 0.25} y={y + 1.65} w={0.42} d={0.08} h={25} z0={13} floor={floor} c={PALETTE.fabricWarm} />
      <IsoBox x={x + 0.78} y={y + 1.42} w={0.36} d={0.32} h={13} z0={0} floor={floor} c={PALETTE.woodWarm} />
      <IsoBox x={x + 1.25} y={y + 1.35} w={0.42} d={0.38} h={13} z0={0} floor={floor} c={PALETTE.fabricWarm} />
      <IsoBox x={x + 1.25} y={y + 1.65} w={0.42} d={0.08} h={25} z0={13} floor={floor} c={PALETTE.fabricWarm} />
    </g>
  );
}

/* ── Configurable Employee Workstation (aligned with structured WORKSTATION_SLOTS) ── */
export function WorkstationSet({
  emp,
  slot,
  x,
  y,
  floor = 1,
  variant = 'dev',
  facing = '+y',
  time = 0,
  isSeated = true,
  isListening = false,
  onSelect,
}) {
  const dw = slot?.w ?? 1.50;
  const dd = slot?.d ?? 0.84;
  const wx = slot?.x ?? x;
  const wy = slot?.y ?? y;
  const cx = slot?.seat?.x ?? (wx + dw / 2);
  const cy = slot?.seat?.y ?? (wy - 0.34);
  const wsFacing = slot?.facing ?? facing;
  const phase = (Number(emp?.id) || 1) * 1.73 + (wx + wy) * 0.61;
  const t = time * 0.001;
  const screenPulse = 0.18 + 0.12 * Math.sin(t * 4.1 + phase);

  const deskColors = variant === 'manager'
    ? PALETTE.woodWarm
    : variant === 'design'
      ? PALETTE.warmWhite
      : PALETTE.woodLight;

  const isDualMonitor = variant === 'dev' || variant === 'backend' || variant === 'devops' || variant === 'qa';
  const hasLaptop = variant === 'frontend' || variant === 'manager' || variant === 'research';
  const hasTablet = variant === 'design';

  return (
    <g className="ag" onClick={onSelect}>
      {/* Chair */}
      <OfficeChair cx={cx} cy={cy} floor={floor} variant="ergo" facing={wsFacing} />

      {/* Seated Agent */}
      {isSeated && (
        <SeatedAgent
          emp={emp}
          cx={cx}
          cy={cy}
          deskY={wy}
          targetX={slot?.monitor?.x}
          targetY={slot?.monitor?.y}
          floor={floor}
          time={time}
          isListening={isListening}
          facing={wsFacing}
        />
      )}

      {/* Desk Legs & Top (height 21.5 so agent torso/head stay prominent above desk & monitor) */}
      <IsoBox x={wx + 0.04} y={wy + 0.04} w={0.10} d={dd - 0.08} h={18.5} z0={0} floor={floor} c={PALETTE.darkMetal} />
      <IsoBox x={wx + dw - 0.14} y={wy + 0.04} w={0.10} d={dd - 0.08} h={18.5} z0={0} floor={floor} c={PALETTE.darkMetal} />
      <IsoBox x={wx} y={wy} w={dw} d={dd} h={21.5} z0={18.5} floor={floor} c={deskColors} />

      {/* Screen Glow */}
      <polygon
        points={pt([P(wx + 0.32, wy + 0.18, 21.7, floor), P(wx + 1.18, wy + 0.18, 21.7, floor), P(wx + 1.18, wy + 0.52, 21.7, floor), P(wx + 0.32, wy + 0.52, 21.7, floor)])}
        fill={`rgba(74, 168, 255, ${screenPulse.toFixed(2)})`}
      />

      {/* Keyboard & Mouse */}
      <IsoBox x={cx - 0.22} y={wy + 0.13} w={0.44} d={0.14} h={22.6} z0={21.5} floor={floor} c={PALETTE.darkMetal} />
      <IsoBox x={cx + 0.28} y={wy + 0.15} w={0.08} d={0.11} h={22.6} z0={21.5} floor={floor} c={PALETTE.darkMetal} />

      {/* Variant Props */}
      {hasTablet && (
        <IsoBox x={wx + 0.14} y={wy + 0.16} w={0.26} d={0.20} h={22.8} z0={21.5} floor={floor} c={['#38468f', '#263270', '#18224f']} />
      )}
      {hasLaptop && (
        <g>
          <IsoBox x={wx + 0.12} y={wy + 0.20} w={0.28} d={0.20} h={22.5} z0={21.5} floor={floor} c={PALETTE.softGray} />
          <IsoBox x={wx + 0.12} y={wy + 0.38} w={0.28} d={0.04} h={29.5} z0={22.5} floor={floor} c={['#4aa8ff', '#2b3773', '#1a224d']} />
        </g>
      )}
      {variant === 'qa' && (
        <IsoBox x={wx + 1.16} y={wy + 0.22} w={0.18} d={0.24} h={23} z0={21.5} floor={floor} c={['#3ddc97', '#238758', '#175c3c']} />
      )}

      {/* Desk Lamp, Mug & Trash Bin */}
      <DeskLamp x={wx + 1.32} y={wy + 0.56} z0={21.5} floor={floor} />
      <CoffeeMug x={wx + 1.24} y={wy + 0.14} z0={21.5} floor={floor} />
      <TrashBin x={wx + dw + 0.04} y={wy + 0.10} floor={floor} />

      {/* Monitors (stand rendered first, screens at z=24.5..35.5 so agent head at z=43 is never hidden) */}
      {isDualMonitor ? (
        <g>
          <IsoBox x={cx - 0.05} y={wy + 0.52} w={0.10} d={0.08} h={24.5} z0={21.5} floor={floor} c={PALETTE.darkMetal} />
          <IsoBox x={cx - 0.34} y={wy + 0.52} w={0.32} d={0.06} h={35.5} z0={24.5} floor={floor} c={['#4f73b8', '#1e2759', '#141b42']} />
          <IsoBox x={cx + 0.04} y={wy + 0.52} w={0.32} d={0.06} h={35.5} z0={24.5} floor={floor} c={['#4f73b8', '#1e2759', '#141b42']} />
        </g>
      ) : (
        <g>
          <IsoBox x={cx - 0.05} y={wy + 0.52} w={0.10} d={0.08} h={24.5} z0={21.5} floor={floor} c={PALETTE.darkMetal} />
          <IsoBox x={cx - 0.31} y={wy + 0.52} w={0.62} d={0.06} h={36.5} z0={24.5} floor={floor} c={['#4f73b8', '#1e2759', '#141b42']} />
        </g>
      )}
    </g>
  );
}

/* ── Bookshelf with Colored Books ── */
export const Bookshelf = React.memo(function Bookshelf({ x, y, w = 1.15, d = 0.38, floor = 1 }) {
  return (
    <g>
      <IsoBox x={x} y={y} w={w} d={d} h={52} z0={0} floor={floor} c={PALETTE.woodDark} />
      <IsoBox x={x + 0.06} y={y + 0.04} w={w - 0.12} d={d - 0.06} h={48} z0={4} floor={floor} c={['#522f16', '#3d2210', '#2b180b']} />
      {[12, 26, 40].map((hz, rowIdx) => (
        <g key={rowIdx}>
          <IsoBox x={x + 0.06} y={y + 0.04} w={w - 0.12} d={d - 0.06} h={hz} z0={hz - 2} floor={floor} c={PALETTE.woodWarm} />
          {[0, 1, 2, 3, 4].map((bIdx) => (
            <IsoBox
              key={bIdx}
              x={x + 0.12 + bIdx * ((w - 0.28) / 5)}
              y={y + 0.08}
              w={0.11}
              d={0.22}
              h={hz + 8 - (bIdx % 2) * 2}
              z0={hz}
              floor={floor}
              c={[BOOK_COLORS[(rowIdx + bIdx) % BOOK_COLORS.length], '#2b3773', '#18224f']}
            />
          ))}
        </g>
      ))}
    </g>
  );
});

/* ── Filing / Storage Cabinet ── */
export const FilingCabinet = React.memo(function FilingCabinet({ x, y, w = 0.68, d = 0.42, h = 34, floor = 1, color = PALETTE.softGray }) {
  return (
    <g>
      <IsoBox x={x} y={y} w={w} d={d} h={h} z0={0} floor={floor} c={color} stroke="#3b4366" />
      {[h * 0.33, h * 0.66].map((hz, idx) => {
        const p1 = P(x + 0.12, y + d + 0.01, hz, floor);
        const p2 = P(x + w - 0.12, y + d + 0.01, hz, floor);
        return <line key={idx} x1={p1[0]} y1={p1[1]} x2={p2[0]} y2={p2[1]} stroke="#262d4d" strokeWidth="1.2" />;
      })}
    </g>
  );
});

/* ── Sofa + Cushions ── */
export const SofaSet = React.memo(function SofaSet({ x, y, w = 1.6, d = 0.65, floor = 1, color = PALETTE.fabricBlue }) {
  return (
    <g>
      <IsoBox x={x} y={y} w={w} d={d} h={12} z0={0} floor={floor} c={color} />
      <IsoBox x={x} y={y + d - 0.14} w={w} d={0.14} h={25} z0={12} floor={floor} c={color} />
      <IsoBox x={x} y={y} w={0.14} d={d} h={20} z0={12} floor={floor} c={color} />
      <IsoBox x={x + w - 0.14} y={y} w={0.14} d={d} h={20} z0={12} floor={floor} c={color} />
      <IsoBox x={x + 0.22} y={y + 0.28} w={0.24} d={0.16} h={18} z0={12} floor={floor} c={['#f5b94a', '#d49e3d', '#a67a29']} />
      <IsoBox x={x + w - 0.46} y={y + 0.28} w={0.24} d={0.16} h={18} z0={12} floor={floor} c={['#e8e2d5', '#c7baa2', '#9e9178']} />
    </g>
  );
});

/* ── Detailed Server Rack (Floor 2 Tech) ── */
export function ServerRack({ x, y, floor = 2, time = 0 }) {
  const t = time * 0.001;
  return (
    <g>
      <IsoBox x={x} y={y} w={0.85} d={0.68} h={58} z0={0} floor={floor} c={['#2f375e', '#1a2040', '#10142b']} stroke="#4f5e9e" />
      {[10, 20, 30, 40, 50].map((hz, idx) => {
        const led = P(x + 0.72, y + 0.69, hz, floor);
        const on = Math.sin(t * (3 + idx) + idx) > -0.2;
        return (
          <g key={idx}>
            <IsoBox x={x + 0.08} y={y + 0.64} w={0.68} d={0.05} h={hz + 4} z0={hz - 2} floor={floor} c={['#3b4366', '#262d4d', '#171c36']} />
            <circle cx={led[0]} cy={led[1]} r="1.5" fill={idx % 3 === 0 ? '#f5b94a' : '#3ddc97'} opacity={on ? 0.95 : 0.25} />
          </g>
        );
      })}
    </g>
  );
}

/* ── Reception Counter & Lounge (Floor 1) ── */
export const ReceptionSet = React.memo(function ReceptionSet({ x = 0.9, y = 6.3, floor = 1 }) {
  return (
    <g>
      <OfficeChair cx={x + 0.95} cy={y - 0.25} floor={floor} variant="ergo" facing="+y" />
      <IsoBox x={x} y={y} w={1.9} d={0.62} h={28} z0={0} floor={floor} c={PALETTE.warmWhite} />
      <IsoBox x={x} y={y + 0.48} w={1.9} d={0.14} h={34} z0={28} floor={floor} c={PALETTE.woodWarm} />
      <IsoBox x={x + 0.75} y={y + 0.18} w={0.44} d={0.06} h={40} z0={28} floor={floor} c={PALETTE.darkMetal} />
      <IsoBox x={x + 0.22} y={y + 0.22} w={0.24} d={0.18} h={30} z0={28} floor={floor} c={['#f5b94a', '#d49e3d', '#a67a29']} />
      <IsoBox x={x + 1.40} y={y + 0.22} w={0.18} d={0.16} h={30} z0={28} floor={floor} c={PALETTE.darkMetal} />
    </g>
  );
});

/* ── Office Cafe / Coffee Shop (Floor 1 Bottom-Right Quadrant) ── */
export function OfficeCafeSet({ x = 6.6, y = 5.8, floor = 1, cafeGuests = [], time = 0, onSelectAgent, onClickCafe }) {
  // Map seated cafe guests to CAFE_SEATS
  const renderCafeTable = (tx, ty, leftSeat, rightSeat, leftEmp, rightEmp) => (
    <g>
      {/* Left chair & guest (behind table in iso depth x+y) */}
      <OfficeChair cx={leftSeat.seatX} cy={leftSeat.seatY} floor={floor} variant="cafe" facing={leftSeat.facing} />
      {leftEmp && (
        <g className="ag" onClick={(e) => { e.stopPropagation(); onSelectAgent && onSelectAgent(leftEmp.id); }}>
          <SeatedAgent
            emp={leftEmp}
            cx={leftSeat.seatX}
            cy={leftSeat.seatY}
            targetX={leftSeat.targetX}
            targetY={leftSeat.targetY}
            floor={floor}
            time={time}
            isResting={!rightEmp}
            isDiscussing={Boolean(rightEmp)}
            facing={leftSeat.facing}
          />
        </g>
      )}

      {/* Cafe Table Pedestal & Top */}
      <IsoBox x={tx + 0.25} y={ty + 0.25} w={0.14} d={0.14} h={17} z0={0} floor={floor} c={PALETTE.darkMetal} />
      <IsoBox x={tx} y={ty} w={0.68} d={0.68} h={20} z0={17} floor={floor} c={PALETTE.cafeCream} stroke="#b8734d" />
      <CoffeeMug x={tx + 0.18} y={ty + 0.24} z0={20} floor={floor} color="#f5b94a" />
      <CoffeeMug x={tx + 0.44} y={ty + 0.36} z0={20} floor={floor} color="#3ddc97" />

      {/* Right chair & guest (in front of table in iso depth x+y) */}
      {rightEmp ? (
        <g className="ag" onClick={(e) => { e.stopPropagation(); onSelectAgent && onSelectAgent(rightEmp.id); }}>
          <OfficeChair cx={rightSeat.seatX} cy={rightSeat.seatY} floor={floor} variant="cafe" facing={rightSeat.facing} skipBackrest={true} />
          <SeatedAgent
            emp={rightEmp}
            cx={rightSeat.seatX}
            cy={rightSeat.seatY}
            targetX={rightSeat.targetX}
            targetY={rightSeat.targetY}
            floor={floor}
            time={time}
            isResting={!leftEmp}
            isDiscussing={Boolean(leftEmp)}
            facing={rightSeat.facing}
          />
          <OfficeChair cx={rightSeat.seatX} cy={rightSeat.seatY} floor={floor} variant="cafe" facing={rightSeat.facing} renderBackrestOnly={true} />
        </g>
      ) : (
        <OfficeChair cx={rightSeat.seatX} cy={rightSeat.seatY} floor={floor} variant="cafe" facing={rightSeat.facing} />
      )}
    </g>
  );

  const guestBySeat = {};
  cafeGuests.forEach((g) => {
    if (g.seatId) guestBySeat[g.seatId] = g.emp;
  });

  const menuPos = P(x + 1.3, y + 0.05, 56, floor);
  const warmGlowPos = P(x + 2.4, y + 2.1, 2, floor);
  const sofaSeat = CAFE_SEATS[4];
  const sofaEmp = sofaSeat ? guestBySeat[sofaSeat.id] : null;

  return (
    <g className="ag" onClick={onClickCafe}>
      {/* Warm Cafe Ambient Lighting Glow */}
      <ellipse cx={warmGlowPos[0]} cy={warmGlowPos[1]} rx={92} ry={46} fill="rgba(245, 185, 74, 0.14)" pointerEvents="none" />

      {/* Coffee Bar Counter */}
      <IsoBox x={x} y={y} w={2.55} d={0.70} h={24} z0={0} floor={floor} c={PALETTE.cafeWood} />
      <IsoBox x={x - 0.04} y={y - 0.02} w={2.63} d={0.74} h={26.5} z0={24} floor={floor} c={PALETTE.cafeCream} />
      {/* Espresso Machine + Grinder */}
      <IsoBox x={x + 0.22} y={y + 0.12} w={0.44} d={0.38} h={41} z0={26.5} floor={floor} c={['#4f5e9e', '#262d4d', '#171c36']} />
      <IsoBox x={x + 0.72} y={y + 0.18} w={0.22} d={0.24} h={37} z0={26.5} floor={floor} c={PALETTE.darkMetal} />
      {/* Pastry Display Case */}
      <IsoBox x={x + 1.08} y={y + 0.14} w={0.54} d={0.38} h={36} z0={26.5} floor={floor} c={['rgba(182,218,255,0.55)', 'rgba(145,198,255,0.45)', 'rgba(120,178,245,0.4)']} stroke="#f5f2eb" />
      <IsoBox x={x + 1.15} y={y + 0.22} w={0.14} d={0.16} h={29.5} z0={26.5} floor={floor} c={['#f5b94a', '#d49e3d', '#a67a29']} />
      <IsoBox x={x + 1.36} y={y + 0.22} w={0.14} d={0.16} h={29.5} z0={26.5} floor={floor} c={['#ff9ad5', '#d46ea8', '#9e4778']} />
      {/* Cup Rack & Coffee Maker */}
      <IsoBox x={x + 1.76} y={y + 0.18} w={0.26} d={0.22} h={34} z0={26.5} floor={floor} c={PALETTE.woodDark} />
      <CoffeeMug x={x + 2.22} y={y + 0.28} z0={26.5} floor={floor} color="#f5f2eb" />
      <CoffeeMug x={x + 2.34} y={y + 0.42} z0={26.5} floor={floor} color="#f5b94a" />

      {/* Hanging Cafe Menu Sign */}
      <rect x={menuPos[0] - 28} y={menuPos[1] - 11} width={56} height={15} rx={3} fill="#18224f" stroke="#f5b94a" strokeWidth="1" />
      <text x={menuPos[0]} y={menuPos[1] - 1} textAnchor="middle" fontSize="6.5" fontWeight="800" fill="#ffd98a">
        KOPI AI CAFE
      </text>

      {/* Snack Shelf, Mini Fridge, Water Dispenser, Trash Bin */}
      <IsoBox x={x + 2.75} y={y} w={0.62} d={0.56} h={40} z0={0} floor={floor} c={PALETTE.woodWarm} stroke="#522f16" />
      <IsoBox x={x + 2.83} y={y + 0.10} w={0.46} d={0.34} h={24} z0={14} floor={floor} c={['#ffd98a', '#f5b94a', '#c88d55']} />
      <IsoBox x={x + 3.55} y={y} w={0.62} d={0.66} h={38} z0={0} floor={floor} c={PALETTE.warmWhite} stroke="#9aa3cc" />
      <IsoBox x={x + 4.35} y={y + 0.08} w={0.44} d={0.44} h={34} z0={0} floor={floor} c={PALETTE.warmWhite} />
      <IsoBox x={x + 4.43} y={y + 0.16} w={0.28} d={0.28} h={46} z0={34} floor={floor} c={['#9ad4ff', '#5fa8e8', '#3c7cb8']} />
      <TrashBin x={x + 4.95} y={y + 0.18} floor={floor} />

      {/* Two Cafe Tables + 4 Seated Guest Slots */}
      {renderCafeTable(
        7.5,
        7.8,
        CAFE_SEATS[0],
        CAFE_SEATS[1],
        guestBySeat[CAFE_SEATS[0].id],
        guestBySeat[CAFE_SEATS[1].id]
      )}
      {renderCafeTable(
        10.0,
        7.8,
        CAFE_SEATS[2],
        CAFE_SEATS[3],
        guestBySeat[CAFE_SEATS[2].id],
        guestBySeat[CAFE_SEATS[3].id]
      )}

      {/* Cafe Lounge Sofa + Warm Floor Lamp + Corner Plant */}
      <SofaSet x={6.45} y={8.95} w={1.45} d={0.58} floor={floor} color={PALETTE.fabricWarm} />
      {sofaEmp && sofaSeat && (
        <g className="ag" onClick={(e) => { e.stopPropagation(); onSelectAgent && onSelectAgent(sofaEmp.id); }}>
          <SeatedAgent
            emp={sofaEmp}
            cx={sofaSeat.seatX}
            cy={sofaSeat.seatY}
            targetX={sofaSeat.targetX}
            targetY={sofaSeat.targetY}
            floor={floor}
            time={time}
            isResting={true}
            facing={sofaSeat.facing}
          />
        </g>
      )}
      <FloorLamp x={11.35} y={8.55} floor={floor} />
      <OfficePlant x={11.1} y={9.2} size="md" floor={floor} />
    </g>
  );
}

/* ── Main Oval Conference Table & Chairs (Floor 3) ── */
export function ConferenceTableSet({ floor = 3, seats = [], seatedAttendees = {}, time = 0, onSelect }) {
  const center = P(3.5, 3.1, 22, floor);
  const baseCenter = P(3.5, 3.1, 0, floor);

  // Split seats by isometric depth (seatX + seatY) relative to table center (3.5 + 3.1 = 6.6)
  const backSeats = seats.filter((s) => s.seatX + s.seatY <= 6.6);
  const frontSeats = seats.filter((s) => s.seatX + s.seatY > 6.6);

  function renderSeat(s, idx, group) {
    const seatIdx = seats.indexOf(s);
    const emp = Array.isArray(seatedAttendees) ? seatedAttendees[seatIdx] : seatedAttendees[seatIdx];
    const isFrontFacingBack = s.facing === '-y' || s.facing === '-x';

    return (
      <g key={`conf-${group}-${idx}`} className="ag" onClick={() => emp && onSelect(emp.id)}>
        {isFrontFacingBack && emp ? (
          <>
            <OfficeChair cx={s.seatX} cy={s.seatY} floor={floor} variant="meeting" facing={s.facing} skipBackrest={true} />
            <SeatedAgent
              emp={emp}
              cx={s.seatX}
              cy={s.seatY}
              targetX={s.targetX}
              targetY={s.targetY}
              floor={floor}
              time={time}
              isDiscussing={true}
              facing={s.facing}
            />
            <OfficeChair cx={s.seatX} cy={s.seatY} floor={floor} variant="meeting" facing={s.facing} renderBackrestOnly={true} />
          </>
        ) : (
          <>
            <OfficeChair cx={s.seatX} cy={s.seatY} floor={floor} variant="meeting" facing={s.facing} />
            {emp && (
              <SeatedAgent
                emp={emp}
                cx={s.seatX}
                cy={s.seatY}
                targetX={s.targetX}
                targetY={s.targetY}
                floor={floor}
                time={time}
                isDiscussing={true}
                facing={s.facing}
              />
            )}
          </>
        )}
      </g>
    );
  }

  return (
    <g>
      {/* 1. Back-row & left-side chairs (behind table — render first) */}
      {backSeats.map((s, idx) => renderSeat(s, idx, 'back'))}

      {/* 2. Table Pedestals */}
      <IsoBox x={2.6} y={2.95} w={0.32} d={0.32} h={21} z0={0} floor={floor} c={PALETTE.darkMetal} />
      <IsoBox x={4.1} y={2.95} w={0.32} d={0.32} h={21} z0={0} floor={floor} c={PALETTE.darkMetal} />

      {/* 3. Oval Conference Table */}
      <ellipse cx={baseCenter[0]} cy={baseCenter[1] - 18} rx={76} ry={38} fill="#875425" />
      <ellipse cx={center[0]} cy={center[1]} rx={76} ry={38} fill="#c89b62" stroke="#dfb885" strokeWidth="1.8" />
      <ellipse cx={center[0]} cy={center[1]} rx={58} ry={29} fill="none" stroke="rgba(196,145,78,0.5)" strokeWidth="0.9" />
      <ellipse cx={center[0]} cy={center[1]} rx={40} ry={20} fill="none" stroke="rgba(196,145,78,0.4)" strokeWidth="0.8" />
      <ellipse cx={center[0]} cy={center[1]} rx={10} ry={5} fill="#262d4d" />
      <circle cx={center[0]} cy={center[1]} r="2.4" fill="#3ddc97" />
      <circle cx={center[0] - 4} cy={center[1] + 1} r="1" fill="#4aa8ff" />
      <circle cx={center[0] + 4} cy={center[1] - 1} r="1" fill="#f5b94a" />
      <IsoBox x={2.5} y={2.52} w={0.28} d={0.20} h={23.5} z0={22} floor={floor} c={PALETTE.softGray} />
      <IsoBox x={2.5} y={2.68} w={0.28} d={0.04} h={28.5} z0={23.5} floor={floor} c={['#4aa8ff', '#2b3773', '#1a224d']} />
      <IsoBox x={4.2} y={3.4} w={0.28} d={0.20} h={23.5} z0={22} floor={floor} c={PALETTE.softGray} />
      <IsoBox x={4.2} y={3.56} w={0.28} d={0.04} h={28.5} z0={23.5} floor={floor} c={['#4aa8ff', '#2b3773', '#1a224d']} />
      <CoffeeMug x={3.0} y={2.6} z0={22} floor={floor} />
      <CoffeeMug x={4.0} y={3.52} z0={22} floor={floor} color="#f5b94a" />

      {/* 4. Front-row & right-side chairs (in front of table — render last) */}
      {frontSeats.map((s, idx) => renderSeat(s, idx, 'front'))}
    </g>
  );
}
