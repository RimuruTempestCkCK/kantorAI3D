import React from 'react';
import { FLOOR_Z, PAbs, pt } from './officeConfig';

/* ── Renders a 2-flight switchback staircase between fromFloor and toFloor ──
 *
 *  Layout (world x,y):
 *    Lower flight : x  11.9 → 13.2,  y 4.0…5.0,  z  z0  → zMid
 *    Landing      : x  13.2 → 13.9,  y 4.0…5.0,  z  zMid (platform)
 *    Upper flight : x  13.2 → 11.9,  y 5.0…6.0,  z  zMid → z1
 *
 *  The staircase shaft is enclosed by a back wall (y = 4.0 face) and
 *  side walls (x = 11.9 / x = 13.9) for a clean architectural look.
 */
export function StaircaseFlight({ fromFloor, toFloor, walkingAgentsOnFlight = [] }) {
  const z0 = FLOOR_Z[fromFloor];
  const z1 = FLOOR_Z[toFloor];
  const zMid = (z0 + z1) / 2;
  const steps = 8; // steps per half-flight

  /* ── Step geometry builders ── */
  const lowerSteps = Array.from({ length: steps }, (_, i) => {
    const t0 = i / steps;
    const t1 = (i + 1) / steps;
    const sx    = 11.9 + t0 * 1.3;
    const sw    = 1.3 / steps + 0.015;
    const zTop  = z0 + t1 * (zMid - z0);
    const zBot  = z0 + t0 * (zMid - z0);
    return { x: sx, y: 4.0, w: sw, d: 0.95, zTop, zBot };
  });

  const upperSteps = Array.from({ length: steps }, (_, i) => {
    const t0 = i / steps;
    const t1 = (i + 1) / steps;
    const sx    = 13.2 - t1 * 1.3;
    const sw    = 1.3 / steps + 0.015;
    const zTop  = zMid + t1 * (z1 - zMid);
    const zBot  = zMid + t0 * (z1 - zMid);
    return { x: sx, y: 5.05, w: sw, d: 0.95, zTop, zBot };
  });

  /* ── Render one isometric step ── */
  const renderStep = (s, key) => {
    const topCol   = fromFloor === 1 ? '#ddd8cc' : '#cdd0de';
    const frontCol = fromFloor === 1 ? '#9ba4c0' : '#8892b8';
    const sideCol  = fromFloor === 1 ? '#7d87ae' : '#6e78a0';

    return (
      <g key={key}>
        {/* side face */}
        <polygon
          points={pt([
            PAbs(s.x + s.w, s.y, s.zBot),
            PAbs(s.x + s.w, s.y + s.d, s.zBot),
            PAbs(s.x + s.w, s.y + s.d, s.zTop),
            PAbs(s.x + s.w, s.y, s.zTop),
          ])}
          fill={sideCol}
        />
        {/* front face */}
        <polygon
          points={pt([
            PAbs(s.x, s.y + s.d, s.zBot),
            PAbs(s.x + s.w, s.y + s.d, s.zBot),
            PAbs(s.x + s.w, s.y + s.d, s.zTop),
            PAbs(s.x, s.y + s.d, s.zTop),
          ])}
          fill={frontCol}
        />
        {/* top tread */}
        <polygon
          points={pt([
            PAbs(s.x, s.y, s.zTop),
            PAbs(s.x + s.w, s.y, s.zTop),
            PAbs(s.x + s.w, s.y + s.d, s.zTop),
            PAbs(s.x, s.y + s.d, s.zTop),
          ])}
          fill={topCol}
          stroke="rgba(130,140,175,0.5)"
          strokeWidth="0.4"
        />
      </g>
    );
  };

  /* ── Landing platform (thicker slab) ── */
  const landingTop  = zMid;
  const landingBot  = zMid - 16;
  const renderLanding = () => (
    <g key="landing">
      {/* side face */}
      <polygon
        points={pt([
          PAbs(13.9, 4.0, landingBot), PAbs(13.9, 5.0, landingBot),
          PAbs(13.9, 5.0, landingTop), PAbs(13.9, 4.0, landingTop),
        ])}
        fill="#6a7496"
      />
      {/* front face */}
      <polygon
        points={pt([
          PAbs(13.2, 5.0, landingBot), PAbs(13.9, 5.0, landingBot),
          PAbs(13.9, 5.0, landingTop), PAbs(13.2, 5.0, landingTop),
        ])}
        fill="#848fad"
      />
      {/* top */}
      <polygon
        points={pt([
          PAbs(13.2, 4.0, landingTop), PAbs(13.9, 4.0, landingTop),
          PAbs(13.9, 5.0, landingTop), PAbs(13.2, 5.0, landingTop),
        ])}
        fill="#e8e2d5"
        stroke="rgba(130,140,175,0.5)"
        strokeWidth="0.5"
      />
    </g>
  );

  /* ── Handrail geometry ── */
  // Lower flight rail along y=4.9 side (front edge of lower steps)
  const lrailA = PAbs(11.9, 4.92, z0 + 28);
  const lrailB = PAbs(13.2, 4.92, zMid + 28);
  // Upper flight rail along y=5.98 side (front edge of upper steps)
  const urailA = PAbs(13.2, 5.98, zMid + 28);
  const urailB = PAbs(11.9, 5.98, z1 + 28);

  /* ── Stair shaft enclosure walls ── */
  // Back wall (y = 4.0) spanning both floors
  const shaftWallY4_bottom  = PAbs(11.9, 4.0, z0);
  const shaftWallY4_top     = PAbs(13.9, 4.0, z1 + 20);

  /* ── Balustrade posts (every 2 steps) ── */
  const lowerPosts = lowerSteps.filter((_, i) => i % 2 === 0).map((s) =>
    PAbs(s.x + s.w / 2, s.y + s.d, s.zTop)
  );
  const upperPosts = upperSteps.filter((_, i) => i % 2 === 0).map((s) =>
    PAbs(s.x + s.w / 2, s.y + s.d, s.zTop)
  );

  const lowerFlightAgents = walkingAgentsOnFlight.filter((node) => (node?.props?.absZ ?? z0) < zMid - 6);
  const upperFlightAgents = walkingAgentsOnFlight.filter((node) => (node?.props?.absZ ?? z0) >= zMid - 6);

  return (
    <g>
      {/* ── Structural Support Columns (outer corners of stair shaft) ── */}
      {[
        [11.9, 4.0],
        [13.9, 4.0],
        [13.9, 6.0],
        [11.9, 6.0],
      ].map(([px, py], idx) => (
        <line
          key={`col-${idx}`}
          x1={PAbs(px, py, z0)[0]}   y1={PAbs(px, py, z0)[1]}
          x2={PAbs(px, py, z1)[0]}   y2={PAbs(px, py, z1)[1]}
          stroke="#38468f"
          strokeWidth="5"
          strokeLinecap="round"
        />
      ))}

      {/* ── Shaft Back Panel (y=4.0 face) for enclosure ── */}
      <polygon
        points={pt([
          PAbs(11.9, 4.0, z0),  PAbs(13.9, 4.0, z0),
          PAbs(13.9, 4.0, z1),  PAbs(11.9, 4.0, z1),
        ])}
        fill="rgba(50,61,120,0.35)"
        stroke="#2b3773"
        strokeWidth="0.6"
      />

      {/* ── Lower Flight Steps ── */}
      {lowerSteps.map((s, i) => renderStep(s, `ls-${fromFloor}-${i}`))}

      {/* ── Mid Landing Platform ── */}
      {renderLanding()}

      {/* ── Agents on Lower Flight & Landing ── */}
      {lowerFlightAgents.map((node) => node)}

      {/* ── Lower Handrail ── */}
      <line x1={lrailA[0]} y1={lrailA[1]} x2={lrailB[0]} y2={lrailB[1]}
        stroke="#f5b94a" strokeWidth="2.6" strokeLinecap="round" />
      {/* Balustrade posts lower */}
      {lowerPosts.map((p, idx) => (
        <line key={`lp-${idx}`}
          x1={p[0]} y1={p[1]}
          x2={p[0]} y2={p[1] - 28}
          stroke="#4f5e9e" strokeWidth="1.4" strokeLinecap="round" />
      ))}

      {/* ── Upper Flight Steps ── */}
      {upperSteps.map((s, i) => renderStep(s, `us-${fromFloor}-${i}`))}

      {/* ── Agents on Upper Flight ── */}
      {upperFlightAgents.map((node) => node)}

      {/* ── Upper Handrail ── */}
      <line x1={urailA[0]} y1={urailA[1]} x2={urailB[0]} y2={urailB[1]}
        stroke="#f5b94a" strokeWidth="2.6" strokeLinecap="round" />
      {/* Balustrade posts upper */}
      {upperPosts.map((p, idx) => (
        <line key={`up-${idx}`}
          x1={p[0]} y1={p[1]}
          x2={p[0]} y2={p[1] - 28}
          stroke="#4f5e9e" strokeWidth="1.4" strokeLinecap="round" />
      ))}

      {/* ── Floor-edge landing strips (connects stair to floor slab) ── */}
      <polygon
        points={pt([
          PAbs(11.9, 4.0, z0), PAbs(13.9, 4.0, z0),
          PAbs(13.9, 6.0, z0), PAbs(11.9, 6.0, z0),
        ])}
        fill="#c9cfeb"
        stroke="rgba(100,110,160,0.5)"
        strokeWidth="0.5"
      />
      <polygon
        points={pt([
          PAbs(11.9, 4.0, z1), PAbs(13.9, 4.0, z1),
          PAbs(13.9, 6.0, z1), PAbs(11.9, 6.0, z1),
        ])}
        fill="#c9cfeb"
        stroke="rgba(100,110,160,0.5)"
        strokeWidth="0.5"
      />
    </g>
  );
}
