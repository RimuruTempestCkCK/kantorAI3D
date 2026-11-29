import React from 'react';
import { P, PALETTE } from './officeConfig';
import {
  IsoBox, Carpet, PartitionWall, OfficePlant, FloorLamp,
  PendantLamp, FloorWhiteboard, FloorShell,
} from './IsoPrimitives';
import {
  ExecutiveDeskSet, Bookshelf, FilingCabinet, SofaSet,
  ReceptionSet, OfficeCafeSet, WorkstationSet,
} from './OfficeFurniture';

const FLOOR = 1;

const ZONES = [
  { x: 0,   y: 0,   w: 5.6, d: 5.2, fill: 'rgba(196, 134, 75, 0.14)' }, // Executive Office
  { x: 5.6, y: 0,   w: 6.4, d: 5.2, fill: 'rgba(61, 220, 151, 0.10)' }, // Management Office
  { x: 0,   y: 5.2, w: 6.2, d: 4.8, fill: 'rgba(236, 229, 214, 0.25)' }, // Reception & Lounge
  { x: 6.2, y: 5.2, w: 5.8, d: 4.8, fill: 'rgba(245, 185, 74, 0.12)' }, // Pantry / Coffee Corner
];

const PARTITIONS = [
  // Vertical x=5.6 (Executive | Management, doorway y=2.1..3.2)
  { x: 5.54, y: 0.0, w: 0.12, d: 2.1 },
  { x: 5.54, y: 3.2, w: 0.12, d: 2.0 },
  // Vertical x=6.2 (Reception | Pantry, doorway y=7.1..8.2)
  { x: 6.14, y: 5.2, w: 0.12, d: 1.9 },
  { x: 6.14, y: 8.2, w: 0.12, d: 1.8 },
  // Horizontal y=5.2 (doorways x=2.3..3.4 and x=8.3..9.4)
  { x: 0.0, y: 5.14, w: 2.3, d: 0.12 },
  { x: 3.4, y: 5.14, w: 2.2, d: 0.12 },
  { x: 5.6, y: 5.14, w: 2.7, d: 0.12 },
  { x: 9.4, y: 5.14, w: 2.6, d: 0.12 },
];

export default function Floor1Executive({
  time,
  clockHands,
  floorEmployees = [],
  layout = {},
  walkStates = {},
  meetingActive = false,
  cafeGuests = [],
  onSelect,
  onClickCafe,
  walkingAgentsOnFloor = [],
}) {
  const items = [];

  // 1. Partition Walls
  PARTITIONS.forEach((seg, idx) => {
    items.push({
      key: `f1-wall-${idx}`,
      depth: seg.x + seg.w / 2 + seg.y + seg.d / 2,
      render: () => <PartitionWall x={seg.x} y={seg.y} w={seg.w} d={seg.d} floor={FLOOR} />,
    });
  });

  // 2. Executive Office (Ruang Bos)
  items.push({
    key: 'f1-boss-bookshelf',
    depth: 0.5 + 0.5,
    render: () => <Bookshelf x={0.35} y={0.25} w={1.15} d={0.38} floor={FLOOR} />,
  });
  items.push({
    key: 'f1-boss-cabinet',
    depth: 4.3 + 0.4,
    render: () => <FilingCabinet x={4.1} y={0.25} w={0.75} d={0.42} h={34} floor={FLOOR} color={PALETTE.woodDark} />,
  });
  items.push({
    key: 'f1-boss-desk',
    depth: 2.6 + 2.1,
    render: () => (
      <ExecutiveDeskSet
        emp={{
          id: 'boss-andre',
          name: 'Bos Andre',
          role_title: 'Owner / CEO',
          status: 'working',
          avatar_config: { skin: '#e9b48a', hair: '#1d1d2b', shirt: '#1a2166', glass: true },
        }}
        x={1.65}
        y={1.65}
        floor={FLOOR}
        time={time}
        onSelect={() => {}}
      />
    ),
  });
  items.push({
    key: 'f1-boss-sofa',
    depth: 1.0 + 4.3,
    render: () => <SofaSet x={0.45} y={3.85} w={1.45} d={0.62} floor={FLOOR} color={PALETTE.fabricWarm} />,
  });
  items.push({
    key: 'f1-boss-plant',
    depth: 4.8 + 4.4,
    render: () => <OfficePlant x={4.85} y={4.35} size="lg" floor={FLOOR} />,
  });
  items.push({
    key: 'f1-boss-lamp',
    depth: 0.45 + 3.4,
    render: () => <FloorLamp x={0.45} y={3.45} floor={FLOOR} />,
  });

  // 3. Management Office
  items.push({
    key: 'f1-mgmt-board',
    depth: 11.2 + 1.0,
    render: () => (
      <FloorWhiteboard
        x={11.1}
        y={0.6}
        w={1.4}
        title="KANBAN"
        items={['#3ddc97', '#f5b94a', '#4aa8ff', '#ff6b6b']}
        floor={FLOOR}
        vertical={true}
      />
    ),
  });
  items.push({
    key: 'f1-mgmt-cabinet',
    depth: 10.8 + 3.2,
    render: () => <FilingCabinet x={10.5} y={2.8} w={0.7} d={0.42} h={34} floor={FLOOR} />,
  });
  items.push({
    key: 'f1-mgmt-printer',
    depth: 10.6 + 3.9,
    render: () => (
      <g>
        <IsoBox x={10.4} y={3.7} w={0.65} d={0.5} h={20} z0={0} floor={FLOOR} c={PALETTE.beige} />
        <IsoBox x={10.48} y={3.78} w={0.48} d={0.34} h={29} z0={20} floor={FLOOR} c={PALETTE.softGray} />
      </g>
    ),
  });
  items.push({
    key: 'f1-mgmt-plant',
    depth: 6.0 + 4.6,
    render: () => <OfficePlant x={5.9} y={4.4} size="md" floor={FLOOR} />,
  });

  // 4. Reception & Waiting Lounge
  items.push({
    key: 'f1-recp-desk',
    depth: 1.8 + 6.4,
    render: () => <ReceptionSet x={0.9} y={6.2} floor={FLOOR} />,
  });
  items.push({
    key: 'f1-recp-sofa',
    depth: 1.5 + 9.1,
    render: () => <SofaSet x={0.8} y={8.7} w={1.7} d={0.68} floor={FLOOR} color={PALETTE.fabricBlue} />,
  });
  items.push({
    key: 'f1-recp-coffee-table',
    depth: 3.4 + 8.6,
    render: () => (
      <g>
        <IsoBox x={3.1} y={8.4} w={0.12} d={0.12} h={8} z0={0} floor={FLOOR} c={PALETTE.darkMetal} />
        <IsoBox x={3.65} y={8.4} w={0.12} d={0.12} h={8} z0={0} floor={FLOOR} c={PALETTE.darkMetal} />
        <IsoBox x={3.0} y={8.3} w={0.9} d={0.55} h={11} z0={8} floor={FLOOR} c={PALETTE.woodLight} />
        <OfficePlant x={3.32} y={8.45} size="sm" floor={FLOOR} z0={11} />
      </g>
    ),
  });
  items.push({
    key: 'f1-recp-lamp',
    depth: 0.4 + 8.6,
    render: () => <FloorLamp x={0.45} y={8.6} floor={FLOOR} />,
  });
  items.push({
    key: 'f1-recp-plant',
    depth: 5.5 + 9.2,
    render: () => <OfficePlant x={5.4} y={9.1} size="lg" floor={FLOOR} />,
  });

  // 5. Office Cafe / Coffee Shop (Bottom-Right Quadrant)
  items.push({
    key: 'f1-cafe-set',
    depth: 8.6 + 7.6,
    render: () => (
      <OfficeCafeSet
        x={6.6}
        y={5.8}
        floor={FLOOR}
        cafeGuests={cafeGuests}
        time={time}
        onSelectAgent={onSelect}
        onClickCafe={onClickCafe}
      />
    ),
  });

  // 6. Floor 1 Employee Workstations
  floorEmployees.forEach((emp) => {
    const info = layout[emp.id];
    if (!info) return;
    const ws = walkStates[emp.id];
    const isSeatedAtDesk = !ws?.walking && !ws?.visiting && !ws?.restingAtCafe && !ws?.inElevator && ws?.elevPhase !== 'waiting_queue' && !meetingActive;
    items.push({
      key: `f1-ws-${emp.id}`,
      depth: info.deskX + 0.75 + info.deskY + 0.42,
      render: () => (
        <WorkstationSet
          emp={emp}
          slot={info.slot}
          x={info.deskX}
          y={info.deskY}
          floor={FLOOR}
          variant={info.variant || 'manager'}
          time={time}
          isSeated={isSeatedAtDesk}
          isListening={Boolean(ws?.isHost)}
          onSelect={() => onSelect(emp.id)}
        />
      ),
    });
  });

  // 7. Walking Agents on Floor 1
  walkingAgentsOnFloor.forEach((wItem) => items.push(wItem));

  items.sort((a, b) => a.depth - b.depth);

  // Room labels
  const labels = [
    [P(2.4, 4.75, 1, FLOOR), 'EXECUTIVE OFFICE', '#875425'],
    [P(8.8, 4.75, 1, FLOOR), 'MANAGEMENT OFFICE', '#1d6e4c'],
    [P(2.8, 9.55, 1, FLOOR), 'RECEPTION & LOUNGE', '#5a6482'],
    [P(9.0, 9.55, 1, FLOOR), 'OFFICE CAFE & LOUNGE', '#a66d37'],
  ];

  return (
    <g>
      <FloorShell
        floor={FLOOR}
        floorTitle="LT. 1 — EXECUTIVE & MGMT"
        zones={ZONES}
        windowsRight={[35, 165]}
        windowsLeft={[40, 175]}
        rightWallExtras={
          <g>
            {/* Company Logo Sign */}
            <rect x={115} y={-88} width={44} height={36} rx={5} fill="#f5b94a" stroke="#18224f" strokeWidth="1.5" />
            <text x={137} y={-72} textAnchor="middle" fontSize="7.5" fontWeight="800" fill="#18224f">KANTOR</text>
            <text x={137} y={-60} textAnchor="middle" fontSize="9.5" fontWeight="900" fill="#18224f">AI 3D</text>
            {/* Wall Clock */}
            <circle cx={312} cy={-64} r={11} fill="#f5f2ec" stroke="#4f5e9e" strokeWidth="2" />
            <line x1={312} y1={-64} x2={312 + clockHands.hx} y2={-64 + clockHands.hy} stroke="#18224f" strokeWidth="1.8" strokeLinecap="round" />
            <line x1={312} y1={-64} x2={312 + clockHands.mx} y2={-64 + clockHands.my} stroke="#18224f" strokeWidth="1.4" strokeLinecap="round" />
          </g>
        }
        leftWallExtras={
          <g>
            {/* Framed Artwork */}
            <rect x={112} y={-82} width={38} height={28} rx={2} fill="#f5f2ec" stroke="#c88d55" strokeWidth="2.5" />
            <circle cx={126} cy={-70} r={6} fill="#f5b94a" />
            <polygon points="116,-58 131,-70 144,-58" fill="#4f73b8" />
          </g>
        }
      />

      {/* Room Carpets */}
      <Carpet x={1.1} y={1.1} w={3.4} d={2.8} fill={PALETTE.carpetBoss[0]} border={PALETTE.carpetBoss[1]} floor={FLOOR} />
      <Carpet x={6.0} y={1.0} w={4.4} d={3.2} fill={PALETTE.carpetMgmt[0]} border={PALETTE.carpetMgmt[1]} floor={FLOOR} />
      <Carpet x={0.6} y={7.4} w={4.3} d={2.2} fill={PALETTE.carpetRecp[0]} border={PALETTE.carpetRecp[1]} floor={FLOOR} />
      <Carpet x={6.6} y={7.3} w={4.8} d={2.0} fill={PALETTE.carpetCafe[0]} border={PALETTE.carpetCafe[1]} floor={FLOOR} />

      {/* Room Labels */}
      {labels.map(([pos, text, color], idx) => (
        <text key={idx} x={pos[0]} y={pos[1]} textAnchor="middle" fontSize="7.8" fontWeight="800" fill={color} opacity="0.88">
          {text}
        </text>
      ))}

      {/* Depth-sorted Furniture & Agents */}
      {items.map((item) => (
        <React.Fragment key={item.key}>{item.render()}</React.Fragment>
      ))}

      {/* Warm Ceiling Pendant Lamps in Pantry */}
      <PendantLamp x={7.8} y={7.2} z={86} floor={FLOOR} />
      <PendantLamp x={9.2} y={7.2} z={86} floor={FLOOR} />
    </g>
  );
}
