import React from 'react';
import { P, PALETTE, MEETING_SEATS } from './officeConfig';
import {
  IsoBox, Carpet, PartitionWall, OfficePlant, FloorLamp,
  PendantLamp, FloorWhiteboard, FloorShell,
} from './IsoPrimitives';
import {
  ConferenceTableSet, SofaSet, Bookshelf, FilingCabinet,
} from './OfficeFurniture';

const FLOOR = 3;

const ZONES = [
  { x: 0,   y: 0,   w: 6.8, d: 6.2, fill: 'rgba(91, 130, 201, 0.14)' }, // Main Conference Room
  { x: 0,   y: 6.2, w: 6.8, d: 3.8, fill: 'rgba(61, 220, 151, 0.10)' }, // Collaboration Area
  { x: 6.8, y: 0,   w: 5.2, d: 10.0, fill: 'rgba(245, 185, 74, 0.10)' }, // Presentation & Planning
];

const PARTITIONS = [
  // Vertical x=6.8 (doorways y=2.8..4.0 and y=7.2..8.4)
  { x: 6.74, y: 0.0, w: 0.12, d: 2.8 },
  { x: 6.74, y: 4.0, w: 0.12, d: 3.2 },
  { x: 6.74, y: 8.4, w: 0.12, d: 1.6 },
  // Horizontal y=6.2 (Conference | Collaboration doorway x=2.8..4.0)
  { x: 0.0, y: 6.14, w: 2.8, d: 0.12 },
  { x: 4.0, y: 6.14, w: 2.8, d: 0.12 },
];

export default function Floor3Meeting({
  time,
  boardNotes = [],
  seatedAttendees = [],
  onSelect,
  walkingAgentsOnFloor = [],
}) {
  const items = [];

  // 1. Partition Walls
  PARTITIONS.forEach((seg, idx) => {
    items.push({
      key: `f3-wall-${idx}`,
      depth: seg.x + seg.w / 2 + seg.y + seg.d / 2,
      render: () => <PartitionWall x={seg.x} y={seg.y} w={seg.w} d={seg.d} floor={FLOOR} />,
    });
  });

  // 2. Main Conference Room (Oval Table + 8 Chairs + Whiteboard + Cabinet + Plants)
  items.push({
    key: 'f3-conf-whiteboard',
    depth: 6.1 + 1.2,
    render: () => (
      <FloorWhiteboard
        x={6.1}
        y={0.6}
        w={1.4}
        title="AGENDA"
        items={['#4aa8ff', '#3ddc97', '#f5b94a']}
        floor={FLOOR}
        vertical={true}
      />
    ),
  });
  items.push({
    key: 'f3-conf-cabinet',
    depth: 0.6 + 0.5,
    render: () => <FilingCabinet x={0.35} y={0.25} w={0.85} d={0.40} h={32} floor={FLOOR} color={PALETTE.woodWarm} />,
  });
  items.push({
    key: 'f3-conf-table',
    depth: 3.5 + 3.1,
    render: () => (
      <ConferenceTableSet
        floor={FLOOR}
        seats={MEETING_SEATS}
        seatedAttendees={seatedAttendees}
        time={time}
        onSelect={onSelect}
      />
    ),
  });
  items.push({
    key: 'f3-conf-plant',
    depth: 0.5 + 5.6,
    render: () => <OfficePlant x={0.35} y={5.4} size="lg" floor={FLOOR} />,
  });

  // 3. Collaboration Area (Modular Sofa + Coffee Table + Bookshelf + Idea Board)
  items.push({
    key: 'f3-collab-sofa',
    depth: 1.4 + 8.8,
    render: () => <SofaSet x={0.7} y={8.4} w={1.8} d={0.68} floor={FLOOR} color={PALETTE.fabricTeal} />,
  });
  items.push({
    key: 'f3-collab-lounge',
    depth: 4.8 + 8.8,
    render: () => <SofaSet x={4.3} y={8.4} w={1.1} d={0.68} floor={FLOOR} color={PALETTE.fabricBlue} />,
  });
  items.push({
    key: 'f3-collab-coffee',
    depth: 3.4 + 8.4,
    render: () => (
      <g>
        <IsoBox x={3.0} y={8.1} w={0.12} d={0.12} h={8} z0={0} floor={FLOOR} c={PALETTE.darkMetal} />
        <IsoBox x={3.7} y={8.1} w={0.12} d={0.12} h={8} z0={0} floor={FLOOR} c={PALETTE.darkMetal} />
        <IsoBox x={2.9} y={8.0} w={1.0} d={0.6} h={11} z0={8} floor={FLOOR} c={PALETTE.woodLight} />
        <OfficePlant x={3.25} y={8.15} size="sm" floor={FLOOR} z0={11} />
      </g>
    ),
  });
  items.push({
    key: 'f3-collab-books',
    depth: 6.1 + 6.9,
    render: () => <Bookshelf x={5.5} y={6.5} w={1.05} d={0.36} floor={FLOOR} />,
  });
  items.push({
    key: 'f3-collab-lamp',
    depth: 0.4 + 7.2,
    render: () => <FloorLamp x={0.45} y={7.2} floor={FLOOR} />,
  });

  // 4. Presentation & Planning Area (Presenter Podium, Audience Chairs, Roadmap Board)
  items.push({
    key: 'f3-pres-podium',
    depth: 9.2 + 1.5,
    render: () => (
      <g>
        <IsoBox x={8.8} y={1.1} w={0.8} d={0.55} h={28} z0={0} floor={FLOOR} c={PALETTE.woodWarm} />
        <IsoBox x={8.95} y={1.25} w={0.38} d={0.24} h={30} z0={28} floor={FLOOR} c={PALETTE.softGray} />
      </g>
    ),
  });
  // Audience chairs (2 rows of 3)
  [
    [7.8, 3.0], [9.0, 3.0], [10.2, 3.0],
    [7.8, 4.3], [9.0, 4.3], [10.2, 4.3],
  ].forEach(([cx, cy], idx) => {
    items.push({
      key: `f3-aud-${idx}`,
      depth: cx + cy,
      render: () => (
        <g>
          <IsoBox x={cx} y={cy} w={0.46} d={0.42} h={13} z0={0} floor={FLOOR} c={PALETTE.fabricBlue} />
          <IsoBox x={cx} y={cy + 0.34} w={0.46} d={0.08} h={25} z0={13} floor={FLOOR} c={PALETTE.fabricBlue} />
        </g>
      ),
    });
  });
  items.push({
    key: 'f3-pres-roadmap',
    depth: 11.1 + 7.6,
    render: () => (
      <FloorWhiteboard
        x={10.9}
        y={7.0}
        w={1.5}
        title="ROADMAP"
        items={['#f5b94a', '#3ddc97', '#4aa8ff', '#c58bff']}
        floor={FLOOR}
        vertical={true}
      />
    ),
  });
  items.push({
    key: 'f3-pres-plant',
    depth: 11.2 + 9.2,
    render: () => <OfficePlant x={11.0} y={9.0} size="md" floor={FLOOR} />,
  });

  // 5. Walking Agents on Floor 3
  walkingAgentsOnFloor.forEach((wItem) => items.push(wItem));

  items.sort((a, b) => a.depth - b.depth);

  const labels = [
    [P(3.4, 5.75, 1, FLOOR), 'MAIN CONFERENCE ROOM', '#2d4b85'],
    [P(3.4, 9.55, 1, FLOOR), 'COLLABORATION LOUNGE', '#1d6e4c'],
    [P(9.3, 9.55, 1, FLOOR), 'PRESENTATION & PLANNING', '#9e6919'],
  ];

  const topicNote = boardNotes[0] ? boardNotes[0].slice(0, 18) : 'AI Strategy Sync';

  return (
    <g>
      <FloorShell
        floor={FLOOR}
        floorTitle="LT. 3 — MEETING & COLLAB"
        zones={ZONES}
        windowsRight={[40, 260]}
        windowsLeft={[40, 175]}
        rightWallExtras={
          <g>
            {/* Large Conference Presentation Screen on Right Wall */}
            <rect x={122} y={-92} width={118} height={62} rx={4} fill="#101738" stroke="#f5b94a" strokeWidth="2.5" />
            <text x={181} y={-68} textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#3ddc97">MEETING DISPLAY</text>
            <text x={181} y={-52} textAnchor="middle" fontSize="7.5" fontWeight="600" fill="#eef1ff">{topicNote}</text>
          </g>
        }
        leftWallExtras={
          <g>
            {/* Inspiration Poster */}
            <rect x={116} y={-84} width={44} height={30} rx={3} fill="#f5b94a" stroke="#18224f" strokeWidth="1.5" />
            <text x={138} y={-66} textAnchor="middle" fontSize="7.5" fontWeight="900" fill="#18224f">IDEAS</text>
          </g>
        }
      />

      {/* Carpets */}
      <Carpet x={1.2} y={1.4} w={4.6} d={3.5} fill={PALETTE.carpetConf[0]} border={PALETTE.carpetConf[1]} floor={FLOOR} />
      <Carpet x={0.6} y={7.4} w={5.2} d={2.1} fill="rgba(61, 220, 151, 0.12)" border="#2ea86f" floor={FLOOR} />
      <Carpet x={7.4} y={2.4} w={3.6} d={3.0} fill="rgba(245, 185, 74, 0.12)" border="#c88d55" floor={FLOOR} />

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

      {/* Conference Pendant Lamps */}
      <PendantLamp x={2.8} y={3.1} z={86} floor={FLOOR} />
      <PendantLamp x={4.2} y={3.1} z={86} floor={FLOOR} />
    </g>
  );
}
