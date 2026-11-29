import React from 'react';
import { P, PALETTE, BOOK_COLORS } from './officeConfig';
import {
  IsoBox, Carpet, PartitionWall, OfficePlant, FloorLamp,
  FloorWhiteboard, FloorShell,
} from './IsoPrimitives';
import {
  WorkstationSet, Bookshelf, FilingCabinet, SofaSet, ServerRack,
} from './OfficeFurniture';

const FLOOR = 2;

const ZONES = [
  { x: 0,   y: 0,   w: 6.4, d: 5.4, fill: 'rgba(74, 168, 255, 0.10)' },  // Tech & Development
  { x: 0,   y: 5.4, w: 6.4, d: 4.6, fill: 'rgba(197, 139, 255, 0.11)' }, // Creative & Design Studio
  { x: 6.4, y: 0,   w: 5.6, d: 5.6, fill: 'rgba(59, 140, 132, 0.11)' },  // Research & Data Room
  { x: 6.4, y: 5.6, w: 5.6, d: 4.4, fill: 'rgba(245, 185, 74, 0.10)' },  // QA & Testing Corner
];

const PARTITIONS = [
  // Vertical x=6.4 (Tech|Research doorway y=2.1..3.3, Creative|QA doorway y=7.2..8.4)
  { x: 6.34, y: 0.0, w: 0.12, d: 2.1 },
  { x: 6.34, y: 3.3, w: 0.12, d: 2.1 },
  { x: 6.34, y: 5.4, w: 0.12, d: 1.8 },
  { x: 6.34, y: 8.4, w: 0.12, d: 1.6 },
  // Horizontal y=5.4 (Tech|Creative doorway x=2.6..3.8)
  { x: 0.0, y: 5.34, w: 2.6, d: 0.12 },
  { x: 3.8, y: 5.34, w: 2.6, d: 0.12 },
  // Horizontal y=5.6 (Research|QA doorway x=8.6..9.8)
  { x: 6.4, y: 5.54, w: 2.2, d: 0.12 },
  { x: 9.8, y: 5.54, w: 2.2, d: 0.12 },
];

export default function Floor2Workspace({
  time,
  floorEmployees = [],
  layout = {},
  walkStates = {},
  meetingActive = false,
  onSelect,
  walkingAgentsOnFloor = [],
}) {
  const items = [];

  // 1. Partition Walls
  PARTITIONS.forEach((seg, idx) => {
    items.push({
      key: `f2-wall-${idx}`,
      depth: seg.x + seg.w / 2 + seg.y + seg.d / 2,
      render: () => <PartitionWall x={seg.x} y={seg.y} w={seg.w} d={seg.d} floor={FLOOR} />,
    });
  });

  // 2. Tech & Development Room Props (Server Racks, Architecture Whiteboard, Bookshelf)
  items.push({
    key: 'f2-tech-server1',
    depth: 5.6 + 0.6,
    render: () => <ServerRack x={5.25} y={0.25} floor={FLOOR} time={time} />,
  });
  items.push({
    key: 'f2-tech-server2',
    depth: 5.6 + 1.45,
    render: () => <ServerRack x={5.25} y={1.08} floor={FLOOR} time={time + 700} />,
  });
  items.push({
    key: 'f2-tech-board',
    depth: 5.5 + 3.9,
    render: () => (
      <FloorWhiteboard
        x={5.4}
        y={3.4}
        w={1.3}
        title="ARCH"
        items={['#4aa8ff', '#3ddc97', '#f5b94a']}
        floor={FLOOR}
        vertical={true}
      />
    ),
  });
  items.push({
    key: 'f2-tech-books',
    depth: 0.6 + 4.7,
    render: () => <Bookshelf x={0.25} y={4.4} w={1.1} d={0.36} floor={FLOOR} />,
  });

  // 3. Creative & Design Studio Props (Moodboard, Creative Sofa, Discussion Table, Plants)
  items.push({
    key: 'f2-cre-board',
    depth: 5.5 + 6.3,
    render: () => (
      <FloorWhiteboard
        x={5.4}
        y={5.8}
        w={1.3}
        title="UI / UX"
        items={['#ff9ad5', '#c58bff', '#f5b94a', '#3ddc97']}
        floor={FLOOR}
        vertical={true}
      />
    ),
  });
  items.push({
    key: 'f2-cre-sofa',
    depth: 4.5 + 9.2,
    render: () => <SofaSet x={3.8} y={8.8} w={1.5} d={0.62} floor={FLOOR} color={PALETTE.fabricTeal} />,
  });
  items.push({
    key: 'f2-cre-plant',
    depth: 0.5 + 9.3,
    render: () => <OfficePlant x={0.35} y={9.1} size="lg" floor={FLOOR} />,
  });
  items.push({
    key: 'f2-cre-lamp',
    depth: 5.7 + 9.1,
    render: () => <FloorLamp x={5.75} y={9.0} floor={FLOOR} />,
  });

  // 4. Research & Data Room Props (Bookshelf, Stats Whiteboard, Filing Cabinet)
  items.push({
    key: 'f2-res-cabinet',
    depth: 11.2 + 0.6,
    render: () => <FilingCabinet x={10.8} y={0.3} w={0.72} d={0.42} h={34} floor={FLOOR} />,
  });
  items.push({
    key: 'f2-res-board',
    depth: 11.1 + 3.4,
    render: () => (
      <FloorWhiteboard
        x={11.0}
        y={2.8}
        w={1.4}
        title="DATA"
        items={['#3ddc97', '#4aa8ff', '#c58bff']}
        floor={FLOOR}
        vertical={true}
      />
    ),
  });
  items.push({
    key: 'f2-res-plant',
    depth: 6.8 + 4.8,
    render: () => <OfficePlant x={6.7} y={4.6} size="md" floor={FLOOR} />,
  });

  // 5. QA & Testing Corner Props (Bug Tracking Board, Device Rack, Cabinet)
  items.push({
    key: 'f2-qa-board',
    depth: 11.1 + 7.1,
    render: () => (
      <FloorWhiteboard
        x={11.0}
        y={6.6}
        w={1.3}
        title="QA BUGS"
        items={['#ff6b6b', '#f5b94a', '#3ddc97']}
        floor={FLOOR}
        vertical={true}
      />
    ),
  });
  items.push({
    key: 'f2-qa-rack',
    depth: 8.6 + 9.2,
    render: () => <FilingCabinet x={8.2} y={8.9} w={0.9} d={0.42} h={28} floor={FLOOR} color={PALETTE.darkMetal} />,
  });
  items.push({
    key: 'f2-qa-plant',
    depth: 11.2 + 9.2,
    render: () => <OfficePlant x={11.1} y={9.0} size="sm" floor={FLOOR} />,
  });

  // 6. Floor 2 Employee Workstations
  floorEmployees.forEach((emp) => {
    const info = layout[emp.id];
    if (!info) return;
    const ws = walkStates[emp.id];
    const isSeatedAtDesk = !ws?.walking && !ws?.visiting && !ws?.restingAtCafe && !ws?.inElevator && ws?.elevPhase !== 'waiting_queue' && !meetingActive;
    items.push({
      key: `f2-ws-${emp.id}`,
      depth: info.deskX + 0.75 + info.deskY + 0.42,
      render: () => (
        <WorkstationSet
          emp={emp}
          slot={info.slot}
          x={info.deskX}
          y={info.deskY}
          floor={FLOOR}
          variant={info.variant || 'dev'}
          time={time}
          isSeated={isSeatedAtDesk}
          isListening={Boolean(ws?.isHost)}
          onSelect={() => onSelect(emp.id)}
        />
      ),
    });
  });

  // 7. Walking Agents on Floor 2
  walkingAgentsOnFloor.forEach((wItem) => items.push(wItem));

  items.sort((a, b) => a.depth - b.depth);

  const labels = [
    [P(2.8, 4.95, 1, FLOOR), 'TECH & DEV ROOM', '#1d4fa3'],
    [P(2.7, 9.55, 1, FLOOR), 'CREATIVE & DESIGN STUDIO', '#6a38a8'],
    [P(9.0, 5.15, 1, FLOOR), 'RESEARCH & DATA ROOM', '#1d6e67'],
    [P(9.0, 9.55, 1, FLOOR), 'QA & TESTING CORNER', '#9e6919'],
  ];

  return (
    <g>
      <FloorShell
        floor={FLOOR}
        floorTitle="LT. 2 — WORKSPACE & LAB"
        zones={ZONES}
        windowsRight={[40, 175]}
        windowsLeft={[40, 175]}
        rightWallExtras={
          <g>
            {/* Architecture Poster */}
            <rect x={120} y={-84} width={40} height={30} rx={3} fill="#18224f" stroke="#4aa8ff" strokeWidth="1.5" />
            <circle cx={132} cy={-70} r={4} fill="#3ddc97" />
            <circle cx={148} cy={-70} r={4} fill="#f5b94a" />
            <line x1={136} y1={-70} x2={144} y2={-70} stroke="#eef1ff" strokeWidth="1.2" />
          </g>
        }
        leftWallExtras={
          <g>
            {/* Color Palette Swatches on Creative Wall */}
            <rect x={115} y={-82} width={44} height={28} rx={3} fill="#f5f2ec" stroke="#c58bff" strokeWidth="1.5" />
            {BOOK_COLORS.slice(0, 4).map((col, idx) => (
              <rect key={idx} x={120 + idx * 9} y={-76} width={7} height={16} rx={1.5} fill={col} />
            ))}
          </g>
        }
      />

      {/* Studio & Research Carpets */}
      <Carpet x={3.2} y={7.8} w={2.4} d={1.6} fill="rgba(197, 139, 255, 0.16)" border="#9b6ad6" floor={FLOOR} />
      <Carpet x={7.0} y={1.1} w={3.8} d={3.2} fill="rgba(59, 140, 132, 0.12)" border="#3b8c84" floor={FLOOR} />

      {/* Room Labels */}
      {labels.map(([pos, text, color], idx) => (
        <text key={idx} x={pos[0]} y={pos[1]} textAnchor="middle" fontSize="7.6" fontWeight="800" fill={color} opacity="0.88">
          {text}
        </text>
      ))}

      {/* Depth-sorted Furniture & Agents */}
      {items.map((item) => (
        <React.Fragment key={item.key}>{item.render()}</React.Fragment>
      ))}
    </g>
  );
}
