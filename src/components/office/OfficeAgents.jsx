import React from 'react';
import { P, PAbs, ST_COLORS } from './officeConfig';

/* Local 2D basis for 4-direction isometric orientation */
const FACING_BASIS = {
  '+y': { fx: 0, fy: 1, rx: 1, ry: 0, showFace: true },
  '-y': { fx: 0, fy: -1, rx: -1, ry: 0, showFace: false },
  '+x': { fx: 1, fy: 0, rx: 0, ry: -1, showFace: true },
  '-x': { fx: -1, fy: 0, rx: 0, ry: 1, showFace: false },
};

/* Derive unified pose from props + employee status */
function resolvePose({ emp, isListening, isDiscussing, isResting }) {
  if (isResting) return 'resting';
  if (isDiscussing) return 'talking';
  if (isListening) return 'listening';
  const st = emp?.status || 'idle';
  if (st === 'working') return 'typing';
  if (st === 'waiting') return 'thinking';
  if (st === 'resting') return 'resting';
  if (st === 'meeting') return 'talking';
  return 'idle';
}

/* ── Seated Agent Body (supports 4-direction facing & natural state-based poses) ── */
export function SeatedAgent({
  emp,
  cx,
  cy,
  deskY,
  targetX,
  targetY,
  floor = 1,
  time = 0,
  isBoss = false,
  isListening = false,
  isDiscussing = false,
  isResting = false,
  facing = '+y',
}) {
  const cfg = emp?.avatar_config || {};
  const skin = cfg.skin || '#f0b27a';
  const hair = cfg.hair || '#222222';
  const shirt = cfg.shirt || '#4aa8e8';
  const sc = isBoss ? '#f5b94a' : (ST_COLORS[emp?.status] || '#f5b94a');

  const basis = FACING_BASIS[facing] || FACING_BASIS['+y'];
  const { fx, fy, rx, ry, showFace } = basis;
  const pose = resolvePose({ emp, isListening, isDiscussing, isResting });

  const phase = (Number(emp?.id) || 1) * 1.73 + (cx + cy) * 0.61;
  const t = time * 0.001;

  // Natural, non-frantic animation curves per pose
  const isTyping = pose === 'typing';
  const isTalking = pose === 'talking';
  const isThinking = pose === 'thinking';
  const isRest = pose === 'resting';

  const typeFreq = isBoss ? 5.8 : 6.8;
  const lTap = isTyping ? Math.max(0, Math.sin(t * typeFreq + phase)) * 1.3 : 0;
  const rTap = isTyping ? Math.max(0, Math.sin(t * typeFreq + phase + Math.PI)) * 1.3 : 0;
  const lDrift = isTalking
    ? Math.sin(t * 2.6 + phase) * 0.04
    : isTyping
      ? Math.sin(t * 1.8 + phase) * 0.018
      : 0;
  const rDrift = isTalking
    ? Math.cos(t * 2.4 + phase) * 0.04
    : isTyping
      ? Math.cos(t * 1.6 + phase) * 0.018
      : 0;

  const breathe = Math.sin(t * 2.1 + phase) * (isRest ? 0.9 : 0.55);
  const headBob = isTalking
    ? Math.sin(t * 2.3 + phase) * 1.1
    : isThinking
      ? Math.sin(t * 1.0 + phase) * 0.9
      : isTyping
        ? Math.sin(t * 1.7 + phase) * 0.45
        : Math.sin(t * 1.2 + phase) * 0.4;
  const headTurn = isTalking
    ? Math.sin(t * 1.4 + phase) * 0.06
    : isListening
      ? 0.05 + Math.sin(t * 0.7 + phase) * 0.02
      : isTyping
        ? Math.sin(t * 0.9 + phase) * 0.025
        : 0;

  // Helper to convert local (forward, right, z) into world P()
  const LP = (fwd, right, z) =>
    P(cx + fx * fwd + rx * right, cy + fy * fwd + ry * right, z, floor);

  // Lower body (seated on chair cushion z=14, knees forward +0.27, feet grounded at z=2)
  const hipL = LP(0.02, -0.11, 15);
  const hipR = LP(0.02, 0.11, 15);
  const kneeL = LP(0.26, -0.12, 14);
  const kneeR = LP(0.26, 0.12, 14);
  const footL = LP(0.30, -0.12, 2);
  const footR = LP(0.30, 0.12, 2);

  const pelvisCenter = LP(0.01, 0, 15);
  const leanFwd = isTyping ? 0.06 : isRest ? -0.04 : isTalking ? 0.02 : 0.03;
  const chestCenter = LP(leanFwd, 0, 31 + breathe);
  const shoulderL = LP(leanFwd, -0.17, 33 + breathe);
  const shoulderR = LP(leanFwd, 0.17, 33 + breathe);
  const elbowL = LP(leanFwd + 0.15, -0.19, 25 + breathe * 0.5);
  const elbowR = LP(leanFwd + 0.15, 0.19, 25 + breathe * 0.5);

  // Hand reach: clamped cleanly so arms never stretch across a room
  let handFwd = 0.38;
  if (facing === '+y' && deskY !== undefined) {
    handFwd = Math.min(Math.max(deskY + 0.17 - cy, 0.28), 0.52);
  } else if (targetX !== undefined && targetY !== undefined) {
    const dist = (targetX - cx) * fx + (targetY - cy) * fy;
    handFwd = Math.min(Math.max(dist, 0.26), 0.46);
  }

  const sipLift = isRest ? Math.max(0, Math.sin(t * 0.65 + phase) - 0.65) * 18 : 0;
  const handZBase = isRest ? 20.5 : isTalking ? 24.8 + Math.sin(t * 2.8 + phase) * 1.4 : isListening ? 21.5 : 22.8;
  const handL = LP(handFwd, -0.11 + lDrift, handZBase + lTap);
  const handR = isThinking
    ? LP(0.18, 0.06, 36 + breathe)
    : isRest && sipLift > 0.5
      ? LP(0.20, 0.08, 22 + sipLift)
      : LP(handFwd, 0.11 + rDrift, handZBase + rTap);

  const headZ = isTyping ? 42.3 : 43.0;
  const headPos = P(
    cx + fx * (leanFwd + 0.02) + rx * headTurn,
    cy + fy * (leanFwd + 0.02) + ry * headTurn,
    headZ + breathe + headBob,
    floor
  );

  return (
    <g>
      {/* Lower Body */}
      <ellipse cx={pelvisCenter[0]} cy={pelvisCenter[1]} rx={8} ry={4.2} fill="#252957" />
      <line x1={hipL[0]} y1={hipL[1]} x2={kneeL[0]} y2={kneeL[1]} stroke="#2d3063" strokeWidth="6.0" strokeLinecap="round" />
      <line x1={hipR[0]} y1={hipR[1]} x2={kneeR[0]} y2={kneeR[1]} stroke="#2d3063" strokeWidth="6.0" strokeLinecap="round" />
      <line x1={kneeL[0]} y1={kneeL[1]} x2={footL[0]} y2={footL[1]} stroke="#242754" strokeWidth="5.4" strokeLinecap="round" />
      <line x1={kneeR[0]} y1={kneeR[1]} x2={footR[0]} y2={footR[1]} stroke="#242754" strokeWidth="5.4" strokeLinecap="round" />

      {/* Torso */}
      <polygon
        points={`
          ${(pelvisCenter[0] - 7).toFixed(1)},${(pelvisCenter[1] - 2).toFixed(1)}
          ${(pelvisCenter[0] + 7).toFixed(1)},${(pelvisCenter[1] - 2).toFixed(1)}
          ${(chestCenter[0] + 8.5).toFixed(1)},${(chestCenter[1] - 3).toFixed(1)}
          ${(chestCenter[0] - 8.5).toFixed(1)},${(chestCenter[1] - 3).toFixed(1)}
        `}
        fill={shirt}
      />
      <rect x={chestCenter[0] - 8.5} y={chestCenter[1] - 6} width={17} height={11.5} rx={5} fill={shirt} />

      {/* Head & Hair */}
      {cfg.long && <rect x={headPos[0] - 8.8} y={headPos[1] - 5} width={17.6} height={17} rx={8} fill={hair} />}
      <circle cx={headPos[0]} cy={headPos[1]} r={8} fill={skin} />
      {showFace ? (
        <>
          <path d={`M${headPos[0] - 8.3} ${headPos[1] + 0.8}A8.3 8.3 0 0 1 ${headPos[0] + 8.3} ${headPos[1] + 0.8}Z`} fill={hair} />
          {(() => {
            const lookDx = (fx - fy) * 1.4;
            return cfg.glass ? (
              <>
                <circle cx={headPos[0] - 3.1 + lookDx} cy={headPos[1] + 1.2} r={2.5} fill="none" stroke="#222" strokeWidth="1.1" />
                <circle cx={headPos[0] + 3.1 + lookDx} cy={headPos[1] + 1.2} r={2.5} fill="none" stroke="#222" strokeWidth="1.1" />
              </>
            ) : (
              <>
                <circle cx={headPos[0] - 2.6 + lookDx} cy={headPos[1] + 1.2} r={1.0} fill="#222" />
                <circle cx={headPos[0] + 2.6 + lookDx} cy={headPos[1] + 1.2} r={1.0} fill="#222" />
              </>
            );
          })()}
        </>
      ) : (
        /* Back/side-back of head shows full hair crown */
        <circle cx={headPos[0]} cy={headPos[1] - 0.5} r={8.2} fill={hair} />
      )}

      {/* Arms */}
      <polyline
        points={`${shoulderL[0].toFixed(1)},${shoulderL[1].toFixed(1)} ${elbowL[0].toFixed(1)},${elbowL[1].toFixed(1)} ${handL[0].toFixed(1)},${handL[1].toFixed(1)}`}
        fill="none" stroke={shirt} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round"
      />
      <polyline
        points={`${shoulderR[0].toFixed(1)},${shoulderR[1].toFixed(1)} ${elbowR[0].toFixed(1)},${elbowR[1].toFixed(1)} ${handR[0].toFixed(1)},${handR[1].toFixed(1)}`}
        fill="none" stroke={shirt} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round"
      />
      <circle cx={handL[0]} cy={handL[1]} r="2.3" fill={skin} />
      <circle cx={handR[0]} cy={handR[1]} r="2.3" fill={skin} />

      {/* Status Dot */}
      <circle cx={headPos[0] + 9.5} cy={headPos[1] - 4} r={2.8} fill={sc} />
    </g>
  );
}

/* ── Walking / Stair-Climbing / Elevator-Riding Agent (supports 3D world absZ) ── */
export function WalkingAgent({ wx, wy, absZ = 0, cfg = {}, status, walkPhase, moving = true, facingDir = 1, onClick }) {
  const [sx, sy] = PAbs(wx, wy, absZ);
  const skin = cfg.skin || '#f0b27a';
  const hair = cfg.hair || '#222222';
  const shirt = cfg.shirt || '#4aa8e8';
  const sc = ST_COLORS[status] || '#f5b94a';
  const lookDx = moving ? facingDir * 1.3 : 0;

  const lLeg = moving ? Math.sin(walkPhase) * 5.8 : 0;
  const rLeg = moving ? Math.sin(walkPhase + Math.PI) * 5.8 : 0;
  const lArm = moving ? Math.sin(walkPhase + Math.PI) * 5 : -1.5;
  const rArm = moving ? Math.sin(walkPhase) * 5 : 1.5;
  const bob = moving ? Math.abs(Math.sin(walkPhase)) * 1.6 : Math.sin(walkPhase * 0.35) * 0.5;

  return (
    <g className="ag" onClick={onClick}>
      <ellipse cx={sx} cy={sy} rx={7.5} ry={3.8} fill="rgba(10,14,44,0.22)" />
      <line x1={sx - 3.2} y1={sy - 18 - bob} x2={sx - 4 + lLeg} y2={sy - 1.5} stroke="#2d3063" strokeWidth="5.6" strokeLinecap="round" />
      <line x1={sx + 3.2} y1={sy - 18 - bob} x2={sx + 4 + rLeg} y2={sy - 1.5} stroke="#2d3063" strokeWidth="5.6" strokeLinecap="round" />
      <rect x={sx - 7.5} y={sy - 37 - bob} width={15} height={20} rx={5.8} fill={shirt} />
      <line x1={sx - 7.5} y1={sy - 33 - bob} x2={sx - 10 + lArm} y2={sy - 19 - bob} stroke={skin} strokeWidth="4.8" strokeLinecap="round" />
      <line x1={sx + 7.5} y1={sy - 33 - bob} x2={sx + 10 + rArm} y2={sy - 19 - bob} stroke={skin} strokeWidth="4.8" strokeLinecap="round" />
      {cfg.long && <rect x={sx - 8.6} y={sy - 51 - bob} width={17.2} height={17} rx={7.5} fill={hair} />}
      <circle cx={sx} cy={sy - 45 - bob} r={7.8} fill={skin} />
      <path d={`M${sx - 8.2} ${sy - 44.2 - bob}A8.2 8.2 0 0 1 ${sx + 8.2} ${sy - 44.2 - bob}Z`} fill={hair} />
      {cfg.glass ? (
        <>
          <circle cx={sx - 3.1 + lookDx} cy={sy - 44.2 - bob} r={2.5} fill="none" stroke="#222" strokeWidth="1.1" />
          <circle cx={sx + 3.1 + lookDx} cy={sy - 44.2 - bob} r={2.5} fill="none" stroke="#222" strokeWidth="1.1" />
        </>
      ) : (
        <>
          <circle cx={sx - 2.6 + lookDx} cy={sy - 44.2 - bob} r={1.0} fill="#222" />
          <circle cx={sx + 2.6 + lookDx} cy={sy - 44.2 - bob} r={1.0} fill="#222" />
        </>
      )}
      <circle cx={sx + 9.5} cy={sy - 50 - bob} r={2.9} fill={sc} />
    </g>
  );
}
