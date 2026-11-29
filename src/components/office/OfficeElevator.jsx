import React from 'react';
import { ELEVATOR_CONFIG, FLOOR_Z, PAbs, pt } from './officeConfig';

/* ── 3-Floor Isometric Elevator Shaft, Moving Cab, Sliding Doors & Floor Indicators ── */
export function OfficeElevator({
  cabZ = 0,
  currentFloor = 1,
  targetFloor = null,
  doorOpen = 0, // 0 = closed, 1 = open
  elevatorState = 'idle',
  passengerCount = 0,
  queueCount = 0,
  passengersInside = [], // rendered <WalkingAgent /> nodes inside cab
  onClick,
}) {
  const { shaftX: sx, shaftY: sy, w, d, capacity } = ELEVATOR_CONFIG;
  const zMin = FLOOR_Z[1];
  const zMax = FLOOR_Z[3] + 92;
  const cabH = 66;

  // Direction arrow
  const dirArrow =
    targetFloor && targetFloor > currentFloor
      ? '▲'
      : targetFloor && targetFloor < currentFloor
        ? '▼'
        : '•';

  return (
    <g className="ag" onClick={onClick}>
      {/* ── 1. Shaft Back Walls (y = sy and x = sx + w) ── */}
      <polygon
        points={pt([
          PAbs(sx, sy, zMin),
          PAbs(sx + w, sy, zMin),
          PAbs(sx + w, sy, zMax),
          PAbs(sx, sy, zMax),
        ])}
        fill="rgba(26, 36, 94, 0.55)"
        stroke="#38468f"
        strokeWidth="0.9"
      />
      <polygon
        points={pt([
          PAbs(sx + w, sy, zMin),
          PAbs(sx + w, sy + d, zMin),
          PAbs(sx + w, sy + d, zMax),
          PAbs(sx + w, sy, zMax),
        ])}
        fill="rgba(36, 50, 118, 0.45)"
        stroke="#38468f"
        strokeWidth="0.9"
      />

      {/* ── 2. Floor Landings & Lobby Door Frames (Floors 1, 2, 3) ── */}
      {[1, 2, 3].map((f) => {
        const fz = FLOOR_Z[f];
        const isCabHere = Math.abs(cabZ - fz) < 6;
        const openAmt = isCabHere ? doorOpen : 0;
        const leafGap = openAmt * 0.46; // each sliding door retracts outward
        const indPos = PAbs(sx + 0.1, sy + d * 0.5, fz + 74);
        const btnPos = PAbs(sx - 0.04, sy + d + 0.14, fz + 34);

        return (
          <g key={`elev-floor-${f}`}>
            {/* Threshold connecting floor slab to shaft */}
            <polygon
              points={pt([
                PAbs(11.95, sy, fz),
                PAbs(sx + w, sy, fz),
                PAbs(sx + w, sy + d, fz),
                PAbs(11.95, sy + d, fz),
              ])}
              fill="#cfd5ee"
              stroke="#7f89bf"
              strokeWidth="0.6"
            />
            {/* Floor Door Frame Top Lintel */}
            <polygon
              points={pt([
                PAbs(sx, sy, fz + 64),
                PAbs(sx, sy + d, fz + 64),
                PAbs(sx, sy + d, fz + 72),
                PAbs(sx, sy, fz + 72),
              ])}
              fill="#263270"
              stroke="#4f5e9e"
              strokeWidth="0.6"
            />
            {/* Floor Indicator Badge */}
            <rect x={indPos[0] - 18} y={indPos[1] - 7} width={36} height={13} rx={4} fill="#101738" stroke="#f5b94a" strokeWidth="0.9" />
            <text x={indPos[0]} y={indPos[1] + 2.5} textAnchor="middle" fontSize="7" fontWeight="800" fill={isCabHere ? '#3ddc97' : '#f5b94a'}>
              {dirArrow} L{currentFloor}
            </text>
            {/* Call Button Panel */}
            <rect x={btnPos[0] - 4} y={btnPos[1] - 8} width={8} height={14} rx={2} fill="#18224f" stroke="#7884b0" strokeWidth="0.7" />
            <circle cx={btnPos[0]} cy={btnPos[1] - 3.5} r={1.6} fill={queueCount > 0 ? '#f5b94a' : '#3ddc97'} />
            <circle cx={btnPos[0]} cy={btnPos[1] + 2} r={1.6} fill="#4aa8ff" />

            {/* Landing Sliding Doors (only closed if cab isn't open here) */}
            {openAmt < 0.96 && (
              <>
                <polygon
                  points={pt([
                    PAbs(sx + 0.02, sy + 0.06, fz),
                    PAbs(sx + 0.02, sy + d * 0.5 - leafGap, fz),
                    PAbs(sx + 0.02, sy + d * 0.5 - leafGap, fz + 64),
                    PAbs(sx + 0.02, sy + 0.06, fz + 64),
                  ])}
                  fill="rgba(162, 206, 250, 0.42)"
                  stroke="#9aa3cc"
                  strokeWidth="0.8"
                />
                <polygon
                  points={pt([
                    PAbs(sx + 0.02, sy + d * 0.5 + leafGap, fz),
                    PAbs(sx + 0.02, sy + d - 0.06, fz),
                    PAbs(sx + 0.02, sy + d - 0.06, fz + 64),
                    PAbs(sx + 0.02, sy + d * 0.5 + leafGap, fz + 64),
                  ])}
                  fill="rgba(162, 206, 250, 0.42)"
                  stroke="#9aa3cc"
                  strokeWidth="0.8"
                />
              </>
            )}
          </g>
        );
      })}

      {/* ── 3. Moving Elevator Cab ── */}
      <g>
        {/* Cab underside / mechanical base */}
        <polygon
          points={pt([
            PAbs(sx + 0.05, sy + d - 0.05, cabZ - 8),
            PAbs(sx + w - 0.05, sy + d - 0.05, cabZ - 8),
            PAbs(sx + w - 0.05, sy + d - 0.05, cabZ),
            PAbs(sx + 0.05, sy + d - 0.05, cabZ),
          ])}
          fill="#262d4d"
        />
        {/* Cab interior floor */}
        <polygon
          points={pt([
            PAbs(sx + 0.05, sy + 0.05, cabZ + 1),
            PAbs(sx + w - 0.05, sy + 0.05, cabZ + 1),
            PAbs(sx + w - 0.05, sy + d - 0.05, cabZ + 1),
            PAbs(sx + 0.05, sy + d - 0.05, cabZ + 1),
          ])}
          fill="#e8e2d5"
          stroke="#f5b94a"
          strokeWidth="0.9"
        />
        {/* Cab interior back panels */}
        <polygon
          points={pt([
            PAbs(sx + 0.05, sy + 0.05, cabZ + 1),
            PAbs(sx + w - 0.05, sy + 0.05, cabZ + 1),
            PAbs(sx + w - 0.05, sy + 0.05, cabZ + cabH),
            PAbs(sx + 0.05, sy + 0.05, cabZ + cabH),
          ])}
          fill="#2b3773"
          stroke="#4f5e9e"
          strokeWidth="0.7"
        />
        <polygon
          points={pt([
            PAbs(sx + w - 0.05, sy + 0.05, cabZ + 1),
            PAbs(sx + w - 0.05, sy + d - 0.05, cabZ + 1),
            PAbs(sx + w - 0.05, sy + d - 0.05, cabZ + cabH),
            PAbs(sx + w - 0.05, sy + 0.05, cabZ + cabH),
          ])}
          fill="#1e2759"
          stroke="#4f5e9e"
          strokeWidth="0.7"
        />
        {/* Interior handrail & ceiling warm light */}
        <polyline
          points={pt([
            PAbs(sx + 0.15, sy + 0.12, cabZ + 22),
            PAbs(sx + w - 0.12, sy + 0.12, cabZ + 22),
            PAbs(sx + w - 0.12, sy + d - 0.15, cabZ + 22),
          ])}
          fill="none"
          stroke="#f5b94a"
          strokeWidth="1.6"
        />

        {/* Passengers standing inside the cab (sorted by depth) */}
        {passengersInside}

        {/* Cab front glass & roof cap */}
        <polygon
          points={pt([
            PAbs(sx + 0.05, sy + d - 0.05, cabZ + 1),
            PAbs(sx + w - 0.05, sy + d - 0.05, cabZ + 1),
            PAbs(sx + w - 0.05, sy + d - 0.05, cabZ + cabH),
            PAbs(sx + 0.05, sy + d - 0.05, cabZ + cabH),
          ])}
          fill="rgba(182, 218, 255, 0.22)"
          stroke="#9aa3cc"
          strokeWidth="0.8"
        />
        <polygon
          points={pt([
            PAbs(sx + 0.05, sy + 0.05, cabZ + cabH),
            PAbs(sx + w - 0.05, sy + 0.05, cabZ + cabH),
            PAbs(sx + w - 0.05, sy + d - 0.05, cabZ + cabH),
            PAbs(sx + 0.05, sy + d - 0.05, cabZ + cabH),
          ])}
          fill="rgba(56, 70, 143, 0.65)"
          stroke="#f5b94a"
          strokeWidth="0.9"
        />
        {/* Cab Capacity Badge */}
        {(() => {
          const capPos = PAbs(sx + w * 0.5, sy + d * 0.5, cabZ + cabH + 8);
          return (
            <g>
              <rect x={capPos[0] - 24} y={capPos[1] - 7} width={48} height={13} rx={6.5} fill="#101738" stroke={elevatorState === 'moving' ? '#3ddc97' : '#f5b94a'} strokeWidth="1" />
              <text x={capPos[0]} y={capPos[1] + 2.5} textAnchor="middle" fontSize="6.8" fontWeight="800" fill="#eef1ff">
                LIFT {passengerCount}/{capacity}
              </text>
            </g>
          );
        })()}
      </g>

      {/* ── 4. Shaft Outer Structural Corner Columns ── */}
      {[
        [sx, sy],
        [sx + w, sy],
        [sx + w, sy + d],
        [sx, sy + d],
      ].map(([cx, cy], idx) => (
        <line
          key={`elev-col-${idx}`}
          x1={PAbs(cx, cy, zMin)[0]}
          y1={PAbs(cx, cy, zMin)[1]}
          x2={PAbs(cx, cy, zMax)[0]}
          y2={PAbs(cx, cy, zMax)[1]}
          stroke="#4f5e9e"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
      ))}
    </g>
  );
}
