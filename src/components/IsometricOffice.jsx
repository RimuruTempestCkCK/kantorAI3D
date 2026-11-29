import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ISO,
  FLOOR_Z,
  ST_COLORS,
  ELEVATOR_CONFIG,
  WORKSTATION_SLOTS,
  MEETING_SEATS,
  CAFE_SEATS,
  ROLE_ACTIVITIES,
  PAbs,
  getEmployeeAssignment,
  buildSameFloorPath,
  build3DPath,
} from './office/officeConfig';
import { WalkingAgent } from './office/OfficeAgents';
import { StaircaseFlight } from './office/OfficeStairs';
import { OfficeElevator } from './office/OfficeElevator';
import Floor1Executive from './office/Floor1Executive';
import Floor2Workspace from './office/Floor2Workspace';
import Floor3Meeting from './office/Floor3Meeting';

/* ── Wrap speech bubble text ── */
function wrapText(t) {
  if (!t) return [];
  if (t.length <= 28) return [t];
  let i = t.lastIndexOf(' ', 28);
  if (i < 8) i = 28;
  return [t.slice(0, i), t.slice(i).trim().slice(0, 30)];
}

/* ── Camera Presets (viewBox [x, y, w, h]) tuned for FLOOR_Z = 0 / 335 / 670 ── */
const CAMERA_PRESETS = {
  all: { x: -30, y: -15, w: 1180, h: 1220 },
  1:   { x: 40,  y: 630, w: 940,  h: 580  },
  2:   { x: 40,  y: 295, w: 940,  h: 580  },
  3:   { x: 40,  y: -40, w: 940,  h: 580  },
};

export default function IsometricOffice({
  employees = [],
  selectedId,
  onSelect,
  bubbles = {},
  boardNotes = [],
  isDiscussing = false,
  agentMoves = {},
}) {
  /* ── Wall Clock ── */
  const now = new Date();
  const mm = now.getMinutes() * 6;
  const hh = (now.getHours() % 12) * 30 + now.getMinutes() / 2;
  const clockHands = {
    hx: 6.5 * Math.sin((hh * Math.PI) / 180),
    hy: -6.5 * Math.cos((hh * Math.PI) / 180),
    mx: 9.0 * Math.sin((mm * Math.PI) / 180),
    my: -9.0 * Math.cos((mm * Math.PI) / 180),
  };

  /* ── Camera State (Pan, Rotate, Pinch/Wheel Zoom & Floor Focus) ── */
  const [focusFloor, setFocusFloor] = useState('all');
  const [viewBox, setViewBox] = useState(CAMERA_PRESETS.all);
  const [camRotate, setCamRotate] = useState(0);
  const [camMode, setCamMode] = useState('pan'); // 'pan' | 'rotate'
  const [isDragging, setIsDragging] = useState(false);
  const [manualMeeting, setManualMeeting] = useState(false);
  const svgRef = useRef(null);
  const pointersRef = useRef(new Map());
  const gestureRef = useRef(null);

  const meetingActive = Boolean(isDiscussing || manualMeeting);

  function selectFloorFocus(key) {
    setFocusFloor(key);
    setViewBox(CAMERA_PRESETS[key] || CAMERA_PRESETS.all);
    if (key === 'all') setCamRotate(0);
  }

  function zoomAt(factor, clientX = null, clientY = null) {
    const svg = svgRef.current;
    const rect = svg ? svg.getBoundingClientRect() : null;
    setViewBox((vb) => {
      const nw = Math.min(Math.max(vb.w * factor, 340), ISO.W * 1.45);
      const nh = nw * (ISO.H / ISO.W);
      if (rect && rect.width > 0 && rect.height > 0 && clientX !== null && clientY !== null) {
        const rx = Math.min(Math.max((clientX - rect.left) / rect.width, 0), 1);
        const ry = Math.min(Math.max((clientY - rect.top) / rect.height, 0), 1);
        const anchorX = vb.x + rx * vb.w;
        const anchorY = vb.y + ry * vb.h;
        return { x: anchorX - rx * nw, y: anchorY - ry * nh, w: nw, h: nh };
      }
      const cx = vb.x + vb.w / 2;
      const cy = vb.y + vb.h / 2;
      return { x: cx - nw / 2, y: cy - nh / 2, w: nw, h: nh };
    });
  }

  function zoomBy(factor) {
    zoomAt(factor);
  }

  /* Mouse wheel zoom (non-passive so page does not scroll while zooming building) */
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e) => {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 1.12 : 0.89;
      zoomAt(factor, e.clientX, e.clientY);
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, []);

  function handlePointerDown(e) {
    if (e.button !== 0 && e.button !== 2) return;
    if (e.target.closest('.ag') || e.target.closest('.pill')) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const pts = Array.from(pointersRef.current.values());
    if (pts.length === 1) {
      const rotateGesture = e.button === 2 || e.shiftKey || camMode === 'rotate';
      gestureRef.current = {
        type: rotateGesture ? 'rotate' : 'pan',
        startX: e.clientX,
        startY: e.clientY,
        origVB: viewBox,
        origRot: camRotate,
      };
      setIsDragging(true);
    } else if (pts.length === 2) {
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      gestureRef.current = {
        type: 'pinch',
        startDist: Math.max(dist, 10),
        startMidX: midX,
        startMidY: midY,
        origVB: viewBox,
      };
      setIsDragging(true);
    }
  }

  function handlePointerMove(e) {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gestureRef.current;
    if (!g) return;

    const svg = e.currentTarget;
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const pts = Array.from(pointersRef.current.values());
    if (g.type === 'pinch' && pts.length >= 2) {
      const dist = Math.max(Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y), 10);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      const scale = g.startDist / dist;
      const nw = Math.min(Math.max(g.origVB.w * scale, 340), ISO.W * 1.45);
      const nh = nw * (ISO.H / ISO.W);
      const rx = Math.min(Math.max((g.startMidX - rect.left) / rect.width, 0), 1);
      const ry = Math.min(Math.max((g.startMidY - rect.top) / rect.height, 0), 1);
      const anchorX = g.origVB.x + rx * g.origVB.w;
      const anchorY = g.origVB.y + ry * g.origVB.h;
      const panDx = ((midX - g.startMidX) / rect.width) * nw;
      const panDy = ((midY - g.startMidY) / rect.height) * nh;
      setViewBox({ x: anchorX - rx * nw - panDx, y: anchorY - ry * nh - panDy, w: nw, h: nh });
    } else if (g.type === 'rotate') {
      const dx = e.clientX - g.startX;
      setCamRotate(Math.min(Math.max(g.origRot + dx * 0.18, -30), 30));
    } else if (g.type === 'pan') {
      const dx = ((e.clientX - g.startX) / rect.width) * g.origVB.w;
      const dy = ((e.clientY - g.startY) / rect.height) * g.origVB.h;
      setViewBox({ ...g.origVB, x: g.origVB.x - dx, y: g.origVB.y - dy });
    }
  }

  function handlePointerUp(e) {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size === 0) {
      gestureRef.current = null;
      setIsDragging(false);
    } else if (pointersRef.current.size === 1) {
      const [rem] = Array.from(pointersRef.current.values());
      gestureRef.current = {
        type: camMode === 'rotate' ? 'rotate' : 'pan',
        startX: rem.x,
        startY: rem.y,
        origVB: viewBox,
        origRot: camRotate,
      };
    }
  }

  const [inspector, setInspector] = useState(null); // { type: 'elevator' | 'cafe' }

  /* ── Assign each employee to their Floor, Room & unique Workstation (no overlap) ── */
  const layout = useMemo(() => {
    const usedIds = new Set();
    const map = {};
    const allRoomsOnFloor2 = ['tech', 'creative', 'research', 'qa'];

    employees.forEach((emp, empIdx) => {
      const { floor, room } = getEmployeeAssignment(emp);
      const primarySlots = WORKSTATION_SLOTS[room] || WORKSTATION_SLOTS.tech;
      let chosen = primarySlots.find((s) => !usedIds.has(s.id));

      // Overflow fallback to any free slot on the same floor before offsetting
      if (!chosen && floor === 2) {
        for (const altRoom of allRoomsOnFloor2) {
          const alt = (WORKSTATION_SLOTS[altRoom] || []).find((s) => !usedIds.has(s.id));
          if (alt) { chosen = alt; break; }
        }
      }

      if (chosen) {
        usedIds.add(chosen.id);
      } else {
        // Synthetic non-overlapping fallback if all desks are occupied
        const base = primarySlots[empIdx % primarySlots.length];
        const tier = Math.floor(empIdx / primarySlots.length);
        chosen = {
          ...base,
          id: `${base.id}-ext-${empIdx}`,
          x: Math.min(10.2, base.x + tier * 0.4),
          y: Math.min(8.6, base.y + tier * 0.9),
          seat: { x: Math.min(10.9, base.seat.x + tier * 0.4), y: Math.min(8.3, base.seat.y + tier * 0.9) },
        };
      }

      const meetingSeatIdx = empIdx % MEETING_SEATS.length;
      const mSeat = MEETING_SEATS[meetingSeatIdx];
      map[emp.id] = {
        floor: chosen.floor,
        room: chosen.room,
        variant: chosen.variant,
        slot: chosen,
        deskX: chosen.x,
        deskY: chosen.y,
        seatX: chosen.seat.x,
        seatY: chosen.seat.y,
        absZ: FLOOR_Z[chosen.floor],
        meetingSeat: mSeat,
        meetingSeatIdx,
      };
    });
    return map;
  }, [employees]);

  /* ── Live Animation, 3D Movement & 4-Capacity Elevator State ── */
  const [animTime, setAnimTime] = useState(0);
  const [walkStates, setWalkStates] = useState({});
  const [elevSnap, setElevSnap] = useState({
    cabZ: FLOOR_Z[1],
    currentFloor: 1,
    targetFloor: null,
    doorOpen: 0,
    state: 'idle',
    passengers: [],
    queueCount: 0,
  });
  const walkRef = useRef({});
  const elevRef = useRef({
    cabZ: FLOOR_Z[1],
    currentFloor: 1,
    targetFloor: null,
    state: 'idle',
    doorOpen: 0,
    passengers: [],
    queue: [],
    timer: 0,
  });
  const lastMoveTsRef = useRef({});
  const returnTimers = useRef({});
  const cafeOccupantsRef = useRef({}); // seatId -> empId
  const prevMeetingRef = useRef(false);
  const rafRef = useRef(null);

  /* ── Break Time State (2-minute cafe break every 10 minutes) ── */
  const BREAK_DURATION_MS = 120_000; // 2 menit
  const BREAK_INTERVAL_MS = 600_000; // setiap 10 menit
  const [breakActive, setBreakActive] = useState(false);
  const [breakCountdown, setBreakCountdown] = useState(0); // detik tersisa
  const breakRef = useRef({ active: false, endAt: 0 });
  const breakCountdownRef = useRef(null);
  const breakEndTimerRef = useRef(null);
  const breakDispatchTimersRef = useRef([]);

  const formatBreakTime = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  /* Initialize walkRef for new employees */
  useEffect(() => {
    employees.forEach((emp) => {
      const info = layout[emp.id];
      if (!info || walkRef.current[emp.id]) return;
      walkRef.current[emp.id] = {
        x: info.seatX,
        y: info.seatY,
        absZ: info.absZ,
        floor: info.floor,
        room: info.room,
        walking: false,
        moving: false,
        visiting: false,
        returning: false,
        inMeeting: false,
        inElevator: false,
        elevPhase: null,
        elevTrip: null,
        restingAtCafe: false,
        cafeSeatId: null,
        activityLabel: null,
        targetFloor: info.floor,
        targetRoom: info.room,
        waypoints: [],
        isHost: false,
      };
    });
  }, [employees, layout]);

  /* Helper: route agent between floors using Elevator (capacity 4) or Stairs */
  const dispatchTrip = (empId, fromFloor, fromRoom, toFloor, toRoom, targetXY, mode, extra = {}) => {
    const st = walkRef.current[empId];
    if (!st) return;

    // Clear any prior elevator reservation for this agent
    const elev = elevRef.current;
    elev.queue = elev.queue.filter((q) => q.empId !== empId);

    st.inElevator = false;
    st.elevPhase = null;
    st.elevTrip = null;
    st.visiting = false;
    st.restingAtCafe = false;
    if (st.cafeSeatId && cafeOccupantsRef.current[st.cafeSeatId] === empId) {
      delete cafeOccupantsRef.current[st.cafeSeatId];
    }
    st.cafeSeatId = extra.cafeSeatId || null;
    st.activityLabel = extra.activityLabel || null;
    st.inMeeting = mode === 'meeting';
    st.returning = mode === 'return';
    st.targetFloor = toFloor;
    st.targetRoom = toRoom;
    st.isHost = false;

    if (fromFloor === toFloor) {
      st.walking = true;
      st.moving = true;
      st.waypoints = buildSameFloorPath(fromFloor, fromRoom, toRoom, targetXY);
      return;
    }

    const floorDist = Math.abs(toFloor - fromFloor);
    const totalElevLoad = elev.queue.length + elev.passengers.length;
    // Use elevator for 2-floor trips or staggered 1-floor trips when queue isn't overloaded
    const preferElevator = (floorDist >= 2 || mode === 'cafe' || empId % 2 === 0) && totalElevLoad < 6;

    if (preferElevator) {
      const qSlot = ELEVATOR_CONFIG.queueSlots[elev.queue.length % ELEVATOR_CONFIG.queueSlots.length];
      st.walking = true;
      st.moving = true;
      st.elevPhase = 'to_queue';
      st.elevTrip = { fromFloor, toFloor, toRoom, targetXY, mode };
      st.waypoints = buildSameFloorPath(fromFloor, fromRoom, 'elevator', [qSlot.x, qSlot.y]);
    } else {
      st.walking = true;
      st.moving = true;
      st.waypoints = build3DPath(fromFloor, fromRoom, toFloor, toRoom, targetXY);
    }
  };

  /* ── Akhiri Break Time lebih awal atau saat rapat dimulai ── */
  const endBreakEarly = (returnToDesk = true) => {
    if (breakCountdownRef.current) {
      clearInterval(breakCountdownRef.current);
      breakCountdownRef.current = null;
    }
    if (breakEndTimerRef.current) {
      clearTimeout(breakEndTimerRef.current);
      breakEndTimerRef.current = null;
    }
    breakDispatchTimersRef.current.forEach((t) => clearTimeout(t));
    breakDispatchTimersRef.current = [];
    breakRef.current.active = false;
    setBreakActive(false);
    setBreakCountdown(0);

    if (returnToDesk) {
      employees.forEach((emp) => {
        const st = walkRef.current[emp.id];
        const info = layout[emp.id];
        if (!st || !info) return;
        if (returnTimers.current[emp.id]) {
          clearTimeout(returnTimers.current[emp.id]);
          delete returnTimers.current[emp.id];
        }
        if ((st.restingAtCafe || st.cafeSeatId) && !st.inMeeting) {
          dispatchTrip(emp.id, st.floor || 1, st.room || 'cafe', info.floor, info.room, [info.seatX, info.seatY], 'return');
        }
      });
    }
  };

  /* ── Break Time: kirim agent ke cafe secara staggered, kembali setelah 2 menit ── */
  const triggerBreak = () => {
    if (breakRef.current.active || meetingActive) return;
    breakRef.current.active = true;
    breakRef.current.endAt = Date.now() + BREAK_DURATION_MS;
    setBreakActive(true);
    setBreakCountdown(Math.round(BREAK_DURATION_MS / 1000));

    // Countdown ticker setiap detik
    if (breakCountdownRef.current) clearInterval(breakCountdownRef.current);
    breakCountdownRef.current = setInterval(() => {
      const remaining = Math.max(0, Math.round((breakRef.current.endAt - Date.now()) / 1000));
      setBreakCountdown(remaining);
      if (remaining <= 0) {
        clearInterval(breakCountdownRef.current);
        breakCountdownRef.current = null;
      }
    }, 1000);

    // Staggered dispatch ke cafe: 1 agent per 2 detik agar tidak tumpuk
    breakDispatchTimersRef.current.forEach((t) => clearTimeout(t));
    breakDispatchTimersRef.current = [];
    let idx = 0;
    const activeEmps = employees.filter((e) => Number(e.is_active) !== 0);
    activeEmps.forEach((emp) => {
      const delay = idx * 2000;
      idx++;
      const tId = setTimeout(() => {
        const st = walkRef.current[emp.id];
        const info = layout[emp.id];
        if (!st || !info || !breakRef.current.active) return;
        if (st.inMeeting || st.restingAtCafe) return;

        const freeSeat = CAFE_SEATS.find((s) => !cafeOccupantsRef.current[s.id]);
        if (!freeSeat) return; // cafe penuh → agent istirahat di tempat
        cafeOccupantsRef.current[freeSeat.id] = emp.id;

        // Waktu kembali = sisa waktu break dari sekarang (maksimal 2 menit)
        const timeLeft = Math.max(10000, breakRef.current.endAt - Date.now());

        if (returnTimers.current[emp.id]) {
          clearTimeout(returnTimers.current[emp.id]);
          delete returnTimers.current[emp.id];
        }

        dispatchTrip(
          emp.id,
          st.floor || info.floor,
          st.room || info.room,
          1,
          'cafe',
          [freeSeat.seatX, freeSeat.seatY],
          'cafe',
          { cafeSeatId: freeSeat.id, activityLabel: '☕ Istirahat Cafe' }
        );

        // Kembali ke workstation saat break selesai
        returnTimers.current[emp.id] = setTimeout(() => {
          const cur = walkRef.current[emp.id];
          if (cur && !meetingActive) {
            dispatchTrip(emp.id, 1, 'cafe', info.floor, info.room, [info.seatX, info.seatY], 'return');
          }
        }, timeLeft);
      }, delay);
      breakDispatchTimersRef.current.push(tId);
    });

    // Akhiri sesi break setelah tepat 2 menit
    if (breakEndTimerRef.current) clearTimeout(breakEndTimerRef.current);
    breakEndTimerRef.current = setTimeout(() => {
      breakRef.current.active = false;
      setBreakActive(false);
      setBreakCountdown(0);
      breakEndTimerRef.current = null;
    }, BREAK_DURATION_MS);
  };

  /* ── Jadwal Break Otomatis setiap 10 menit ── */
  useEffect(() => {
    if (!employees.length) return;
    let periodic = null;
    const firstTimer = setTimeout(() => {
      triggerBreak();
      periodic = setInterval(triggerBreak, BREAK_INTERVAL_MS);
    }, BREAK_INTERVAL_MS);
    return () => {
      clearTimeout(firstTimer);
      if (periodic) clearInterval(periodic);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employees.length]);

  /* ── Interactive Meeting Room (Floor 3) Transitions ── */
  useEffect(() => {
    if (meetingActive === prevMeetingRef.current) return;
    prevMeetingRef.current = meetingActive;
    if (meetingActive && breakRef.current.active) {
      endBreakEarly(false);
    }

    employees.forEach((emp) => {
      const info = layout[emp.id];
      const st = walkRef.current[emp.id];
      if (!info || !st) return;
      if (Number(emp.is_active) === 0) return;

      if (returnTimers.current[emp.id]) {
        clearTimeout(returnTimers.current[emp.id]);
        delete returnTimers.current[emp.id];
      }

      if (meetingActive) {
        const mSeat = info.meetingSeat;
        dispatchTrip(
          emp.id,
          st.floor || info.floor,
          st.room || info.room,
          3,
          'conference',
          [mSeat.seatX, mSeat.seatY],
          'meeting',
          { activityLabel: 'Menuju Ruang Rapat Lt. 3' }
        );
      } else {
        dispatchTrip(
          emp.id,
          st.floor || 3,
          st.room || 'conference',
          info.floor,
          info.room,
          [info.seatX, info.seatY],
          'return',
          { activityLabel: null }
        );
      }
    });
  }, [meetingActive, employees, layout]);

  /* ── Autonomous Movement (visit / roam / stay) ── */
  useEffect(() => {
    if (meetingActive) return;

    const sendHome = (empId) => {
      const st = walkRef.current[empId];
      const info = layout[empId];
      if (!st || !info) return;
      if ((st.walking || st.restingAtCafe || st.inElevator) && !st.returning) {
        dispatchTrip(
          empId,
          st.floor || info.floor,
          st.room || info.room,
          info.floor,
          info.room,
          [info.seatX, info.seatY],
          'return',
          { activityLabel: null }
        );
      }
    };

    Object.entries(agentMoves).forEach(([idStr, move]) => {
      const empId = Number(idStr);
      if (!move || !move.ts || lastMoveTsRef.current[empId] === move.ts) return;
      lastMoveTsRef.current[empId] = move.ts;

      const vSt = walkRef.current[empId];
      const vInfo = layout[empId];
      if (!vSt || !vInfo) return;

      if (returnTimers.current[empId]) {
        clearTimeout(returnTimers.current[empId]);
        delete returnTimers.current[empId];
      }

      if (move.action === 'visit' && move.targetId && layout[move.targetId]) {
        const hInfo = layout[move.targetId];
        const hSt = walkRef.current[move.targetId];
        if (hSt) hSt.isHost = true;

        const standXY = [hInfo.deskX > 6 ? hInfo.deskX - 0.55 : hInfo.deskX + 1.75, hInfo.deskY + 0.35];
        dispatchTrip(
          empId,
          vSt.floor || vInfo.floor,
          vSt.room || vInfo.room,
          hInfo.floor,
          hInfo.room,
          standXY,
          'visit',
          { activityLabel: 'Berdiskusi dengan rekan' }
        );

        returnTimers.current[empId] = setTimeout(() => {
          if (hSt) hSt.isHost = false;
          sendHome(empId);
        }, 9000);
      } else if (move.action === 'roam') {
        const roamXY = [Math.min(11.2, vInfo.deskX + 1.2), Math.min(9.2, vInfo.deskY + 1.1)];
        dispatchTrip(empId, vInfo.floor, vInfo.room, vInfo.floor, vInfo.room, roamXY, 'roam', { activityLabel: 'Keliling ruangan' });
        returnTimers.current[empId] = setTimeout(() => sendHome(empId), 6500);
      } else if (move.action === 'stay') {
        sendHome(empId);
      }
    });
  }, [agentMoves, layout, meetingActive]);

  /* ── Staggered Corporate Ecosystem & Cafe Break Scheduler ── */
  useEffect(() => {
    if (meetingActive || !employees.length) return;
    let tickIdx = 0;

    const timer = setInterval(() => {
      const candidates = employees.filter((e) => {
        if (Number(e.is_active) === 0) return false;
        const st = walkRef.current[e.id];
        return st && !st.walking && !st.inElevator && !st.inMeeting && !st.restingAtCafe && !st.isHost;
      });
      if (!candidates.length) return;

      const emp = candidates[tickIdx % candidates.length];
      tickIdx++;
      const info = layout[emp.id];
      const st = walkRef.current[emp.id];
      if (!info || !st) return;

      const occupiedCafeCount = Object.keys(cafeOccupantsRef.current).length;
      const shouldTakeCoffeeBreak = (emp.status === 'resting' || tickIdx % 3 === 0) && occupiedCafeCount < 2;

      if (shouldTakeCoffeeBreak) {
        const freeSeat = CAFE_SEATS.find((s) => !cafeOccupantsRef.current[s.id]);
        if (freeSeat) {
          cafeOccupantsRef.current[freeSeat.id] = emp.id;
          dispatchTrip(
            emp.id,
            st.floor || info.floor,
            st.room || info.room,
            1,
            'cafe',
            [freeSeat.seatX, freeSeat.seatY],
            'cafe',
            { cafeSeatId: freeSeat.id, activityLabel: 'Istirahat di Cafe' }
          );
          returnTimers.current[emp.id] = setTimeout(() => {
            const cur = walkRef.current[emp.id];
            if (cur && !meetingActive) {
              dispatchTrip(emp.id, 1, 'cafe', info.floor, info.room, [info.seatX, info.seatY], 'return');
            }
          }, 12500);
          return;
        }
      }

      // Otherwise perform a contextual role-based activity
      const rolePois = ROLE_ACTIVITIES[info.room] || ROLE_ACTIVITIES.tech;
      const poi = rolePois[tickIdx % rolePois.length];
      if (!poi) return;

      dispatchTrip(
        emp.id,
        st.floor || info.floor,
        st.room || info.room,
        poi.floor,
        poi.room,
        [poi.x, poi.y],
        'visit',
        { activityLabel: poi.label }
      );

      returnTimers.current[emp.id] = setTimeout(() => {
        const cur = walkRef.current[emp.id];
        if (cur && !meetingActive) {
          dispatchTrip(emp.id, poi.floor, poi.room, info.floor, info.room, [info.seatX, info.seatY], 'return');
        }
      }, 8500);
    }, 7000);

    return () => clearInterval(timer);
  }, [employees, layout, meetingActive]);

  /* ── Single RAF Loop: 3D Walk, Staircase & 4-Capacity Elevator State Machine ── */
  useEffect(() => {
    const SPEED_XY = 0.068;
    const CAB_SPEED = 0.24; // px per ms (~1.4s per floor)
    let lastUpdate = 0;

    const tick = (nowTs) => {
      if (nowTs - lastUpdate >= 33) {
        const dt = lastUpdate ? Math.min(nowTs - lastUpdate, 66) : 33;
        lastUpdate = nowTs;
        setAnimTime(nowTs);

        // 1. Update Elevator State Machine
        const elev = elevRef.current;
        const { shaftX, shaftY, lobbyX, lobbyY, cabSlots, capacity } = ELEVATOR_CONFIG;

        if (elev.state === 'idle') {
          if (elev.passengers.length > 0) {
            elev.targetFloor = elev.passengers[0].toFloor;
            elev.state = elev.targetFloor === elev.currentFloor ? 'doors_opening' : 'moving';
          } else if (elev.queue.length > 0) {
            const sameFloorReq = elev.queue.find((q) => q.fromFloor === elev.currentFloor);
            if (sameFloorReq) {
              elev.state = 'doors_opening';
            } else {
              elev.targetFloor = elev.queue[0].fromFloor;
              elev.state = 'moving';
            }
          }
        } else if (elev.state === 'moving') {
          const targetZ = FLOOR_Z[elev.targetFloor] ?? FLOOR_Z[1];
          const dz = targetZ - elev.cabZ;
          const step = CAB_SPEED * dt;
          if (Math.abs(dz) <= step) {
            elev.cabZ = targetZ;
            elev.currentFloor = elev.targetFloor;
            elev.targetFloor = null;
            elev.state = 'doors_opening';
          } else {
            elev.cabZ += Math.sign(dz) * step;
            if (elev.cabZ >= FLOOR_Z[3] - 40) elev.currentFloor = 3;
            else if (elev.cabZ >= FLOOR_Z[2] - 40) elev.currentFloor = 2;
            else elev.currentFloor = 1;
          }
          // Sync passenger absZ with moving cab
          elev.passengers.forEach((p) => {
            const pSt = walkRef.current[p.empId];
            if (pSt) pSt.absZ = elev.cabZ;
          });
        } else if (elev.state === 'doors_opening') {
          elev.doorOpen = Math.min(1, elev.doorOpen + dt * 0.0045);
          if (elev.doorOpen >= 1) {
            elev.state = 'boarding';
            elev.timer = 650;

            // Exit passengers whose destination is currentFloor
            const remaining = [];
            elev.passengers.forEach((p) => {
              if (p.toFloor === elev.currentFloor) {
                const pSt = walkRef.current[p.empId];
                if (pSt) {
                  pSt.inElevator = false;
                  pSt.elevPhase = null;
                  pSt.elevTrip = null;
                  pSt.absZ = FLOOR_Z[elev.currentFloor];
                  pSt.floor = elev.currentFloor;
                  pSt.room = p.toRoom;
                  pSt.walking = true;
                  pSt.moving = true;
                  pSt.waypoints = [
                    { x: lobbyX, y: lobbyY, absZ: FLOOR_Z[elev.currentFloor] },
                    ...buildSameFloorPath(elev.currentFloor, 'elevator', p.toRoom, p.targetXY),
                  ];
                }
              } else {
                remaining.push(p);
              }
            });
            elev.passengers = remaining;
          }
        } else if (elev.state === 'boarding') {
          // Board queued agents on currentFloor up to capacity = 4
          if (elev.passengers.length < capacity) {
            const usedSlots = new Set(elev.passengers.map((p) => p.slotIdx));
            const nextQueue = [];
            elev.queue.forEach((q) => {
              if (q.fromFloor === elev.currentFloor && elev.passengers.length < capacity) {
                const freeSlotIdx = [0, 1, 2, 3].find((idx) => !usedSlots.has(idx));
                if (freeSlotIdx !== undefined) {
                  usedSlots.add(freeSlotIdx);
                  const slot = cabSlots[freeSlotIdx];
                  elev.passengers.push({
                    empId: q.empId,
                    slotIdx: freeSlotIdx,
                    toFloor: q.toFloor,
                    toRoom: q.toRoom,
                    targetXY: q.targetXY,
                  });
                  const qSt = walkRef.current[q.empId];
                  if (qSt) {
                    qSt.walking = false;
                    qSt.moving = true;
                    qSt.inElevator = true;
                    qSt.elevPhase = 'riding';
                    qSt.absZ = elev.cabZ;
                  }
                  return;
                }
              }
              nextQueue.push(q);
            });
            elev.queue = nextQueue;
          }

          // Smoothly walk boarding passengers into their cab slot (no teleport)
          elev.passengers.forEach((p) => {
            const pSt = walkRef.current[p.empId];
            const slot = cabSlots[p.slotIdx];
            if (!pSt || !slot) return;
            const tx = shaftX + slot.dx;
            const ty = shaftY + slot.dy;
            const dx = tx - pSt.x;
            const dy = ty - pSt.y;
            const dist = Math.hypot(dx, dy);
            if (dist <= SPEED_XY + 0.02) {
              pSt.x = tx;
              pSt.y = ty;
              pSt.moving = false;
            } else {
              pSt.x += (dx / dist) * SPEED_XY;
              pSt.y += (dy / dist) * SPEED_XY;
              pSt.moving = true;
            }
            pSt.absZ = elev.cabZ;
          });

          elev.timer -= dt;
          if (elev.timer <= 0) {
            elev.passengers.forEach((p) => {
              const pSt = walkRef.current[p.empId];
              const slot = cabSlots[p.slotIdx];
              if (pSt && slot) {
                pSt.x = shaftX + slot.dx;
                pSt.y = shaftY + slot.dy;
                pSt.moving = false;
              }
            });
            elev.state = 'doors_closing';
          }
        } else if (elev.state === 'doors_closing') {
          elev.doorOpen = Math.max(0, elev.doorOpen - dt * 0.0045);
          if (elev.doorOpen <= 0) {
            elev.state = 'idle';
          }
        }

        // 2. Update All Agents
        const snap = {};
        employees.forEach((emp) => {
          const info = layout[emp.id];
          const st = walkRef.current[emp.id];
          if (!info || !st) return;

          if (st.walking) {
            const wp = st.waypoints[0];
            if (!wp) {
              if (st.elevPhase === 'to_queue' && st.elevTrip) {
                st.walking = false;
                st.moving = false;
                st.elevPhase = 'waiting_queue';
                if (!elev.queue.some((q) => q.empId === emp.id)) {
                  elev.queue.push({ empId: emp.id, ...st.elevTrip });
                }
              } else if (st.returning) {
                st.x = info.seatX;
                st.y = info.seatY;
                st.absZ = info.absZ;
                st.floor = info.floor;
                st.room = info.room;
                st.walking = false;
                st.moving = false;
                st.returning = false;
                st.restingAtCafe = false;
                st.activityLabel = null;
              } else if (st.inMeeting) {
                st.walking = false;
                st.moving = false;
                st.floor = 3;
                st.room = 'conference';
                st.absZ = FLOOR_Z[3];
                st.activityLabel = null;
              } else if (st.cafeSeatId) {
                st.walking = false;
                st.moving = false;
                st.restingAtCafe = true;
                st.floor = 1;
                st.room = 'cafe';
                st.absZ = FLOOR_Z[1];
              } else {
                st.walking = false;
                st.moving = false;
                st.visiting = true;
                st.floor = st.targetFloor || st.floor;
                st.room = st.targetRoom || st.room;
              }
            } else {
              st.moving = true;
              const dx = wp.x - st.x;
              const dy = wp.y - st.y;
              const dz = wp.absZ - st.absZ;
              const distXY = Math.hypot(dx, dy);
              const stepXY = SPEED_XY * (dt / 33);
              const stepZ = Math.abs(dz) > 0.5 ? (stepXY / Math.max(distXY, 0.05)) * dz : dz;
              if (Math.abs(dx - dy) > 0.02) {
                st.facingDir = (dx - dy) >= 0 ? 1 : -1;
              }

              if (distXY <= stepXY + 0.02) {
                st.x = wp.x;
                st.y = wp.y;
                st.absZ = wp.absZ;
                st.waypoints.shift();
              } else {
                st.x += (dx / distXY) * stepXY;
                st.y += (dy / distXY) * stepXY;
                st.absZ += stepZ;
              }
            }
          }

          snap[emp.id] = {
            x: st.x,
            y: st.y,
            absZ: st.absZ,
            walking: st.walking,
            moving: st.moving,
            facingDir: st.facingDir || 1,
            visiting: st.visiting,
            inMeeting: st.inMeeting,
            inElevator: st.inElevator,
            elevPhase: st.elevPhase,
            restingAtCafe: st.restingAtCafe,
            cafeSeatId: st.cafeSeatId,
            activityLabel: st.activityLabel,
            isHost: st.isHost,
            phase: nowTs * 0.013,
          };
        });

        setElevSnap({
          cabZ: elev.cabZ,
          currentFloor: elev.currentFloor,
          targetFloor: elev.targetFloor,
          doorOpen: elev.doorOpen,
          state: elev.state,
          passengers: elev.passengers.map((p) => ({ ...p })),
          queueCount: elev.queue.length,
        });
        if (Object.keys(snap).length) setWalkStates(snap);
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [employees, layout]);

  /* ── Partition Employees & Walking Agents by Floor / Staircase Flight ── */
  const floor1Emps = employees.filter((e) => layout[e.id]?.floor === 1);
  const floor2Emps = employees.filter((e) => layout[e.id]?.floor === 2);

  const walkingByFloor = { 1: [], 2: [], 3: [] };
  const walkingOnFlight12 = [];
  const walkingOnFlight23 = [];
  const seatedAtConference = {};

  // Build cafe guests from walkStates
  const cafeGuestsBySeat = {};
  employees.forEach((emp) => {
    const ws = walkStates[emp.id];
    if (ws?.restingAtCafe && ws?.cafeSeatId) {
      cafeGuestsBySeat[ws.cafeSeatId] = { emp, seatId: ws.cafeSeatId };
    }
  });
  const cafeGuests = Object.values(cafeGuestsBySeat);

  // Passengers inside elevator cab
  const elevPassengerNodes = elevSnap.passengers.map((p) => {
    const emp = employees.find((e) => e.id === p.empId);
    if (!emp) return null;
    const ws = walkStates[emp.id];
    const slot = ELEVATOR_CONFIG.cabSlots?.[p.slotIdx] || { dx: 0, dy: 0 };
    return (
      <WalkingAgent
        key={`elev-pass-${emp.id}`}
        wx={ws?.x ?? (ELEVATOR_CONFIG.shaftX + slot.dx)}
        wy={ws?.y ?? (ELEVATOR_CONFIG.shaftY + slot.dy)}
        absZ={elevSnap.cabZ}
        cfg={emp.avatar_config || {}}
        status={emp.status}
        walkPhase={ws?.phase || 0}
        moving={Boolean(ws?.moving)}
        onClick={() => onSelect(emp.id)}
      />
    );
  }).filter(Boolean);

  employees.forEach((emp) => {
    const info = layout[emp.id];
    const ws = walkStates[emp.id];
    if (!info || !ws) return;

    if (ws.inMeeting && !ws.walking && !ws.moving && ws.absZ >= FLOOR_Z[3] - 5) {
      seatedAtConference[info.meetingSeatIdx] = emp;
      return;
    }
    if (ws.restingAtCafe || ws.inElevator) return;

    if (ws.walking || ws.moving || ws.visiting || ws.elevPhase === 'waiting_queue') {
      const node = (
        <WalkingAgent
          key={`walk-${emp.id}`}
          wx={ws.x}
          wy={ws.y}
          absZ={ws.absZ}
          cfg={emp.avatar_config || {}}
          status={emp.status}
          walkPhase={ws.phase}
          moving={ws.moving}
          facingDir={ws.facingDir || 1}
          onClick={() => onSelect(emp.id)}
        />
      );

      if (ws.absZ > FLOOR_Z[1] + 8 && ws.absZ < FLOOR_Z[2] - 8) {
        walkingOnFlight12.push(node);
      } else if (ws.absZ > FLOOR_Z[2] + 8 && ws.absZ < FLOOR_Z[3] - 8) {
        walkingOnFlight23.push(node);
      } else {
        const f = ws.absZ >= FLOOR_Z[3] - 8 ? 3 : ws.absZ >= FLOOR_Z[2] - 8 ? 2 : 1;
        walkingByFloor[f].push({
          key: `walk-${emp.id}`,
          depth: ws.x + ws.y,
          render: () => node,
        });
      }
    }
  });

  const notes = boardNotes.length
    ? boardNotes.slice(0, 6)
    : ['AI Architecture', 'UI/UX Sprint', 'QA Check'];

  const totalActive = employees.filter((e) => Number(e.is_active) !== 0).length;
  const workingCount = employees.filter((e) => {
    const ws = walkStates[e.id];
    return ws && !ws.walking && !ws.visiting && !ws.inMeeting && !ws.restingAtCafe && !ws.inElevator && ws.elevPhase !== 'waiting_queue';
  }).length;
  const walkingCount = employees.filter((e) => walkStates[e.id]?.walking || walkStates[e.id]?.elevPhase === 'waiting_queue').length;
  const meetingCount = Object.keys(seatedAtConference).length;
  const cafeCount = cafeGuests.length;
  const elevCount = elevSnap.passengers.length;

  return (
    <div className="stage" style={{ position: 'relative' }}>
      {/* ── Office Camera & Interaction Toolbar ── */}
      <div className="office-toolbar">
        <div className="office-toolbar-group">
          {[
            ['all', '🏢 Semua'],
            ['3',   '📊 Lt.3'],
            ['2',   '💻 Lt.2'],
            ['1',   '👔 Lt.1'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`ghost sm ${focusFloor === key ? 'active-pill' : ''}`}
              onClick={() => selectFloorFocus(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="office-toolbar-group" style={{ fontSize: 11, color: 'var(--mut)', gap: 10 }}>
          <span title="Total karyawan aktif">👥 {totalActive}</span>
          <span style={{ color: '#3ddc97' }} title="Sedang bekerja">💼 {workingCount}</span>
          {walkingCount > 0 && <span style={{ color: '#f5b94a' }} title="Berjalan">🚶 {walkingCount}</span>}
          {meetingCount > 0 && <span style={{ color: '#4aa8ff' }} title="Rapat">📋 {meetingCount}</span>}
          {cafeCount > 0 && <span style={{ color: '#b8734d' }} title="Di Cafe">☕ {cafeCount}</span>}
          {elevCount > 0 && <span style={{ color: '#8892c9' }} title="Di Lift">🛗 {elevCount}</span>}
        </div>

        <div className="office-toolbar-group">
          <button
            type="button"
            className={`sm ${breakActive ? 'active-pill' : 'ghost'}`}
            onClick={() => (breakActive ? endBreakEarly(true) : triggerBreak())}
            disabled={meetingActive}
            title={breakActive ? 'Klik untuk akhiri waktu istirahat lebih awal' : 'Istirahat di Cafe selama 2 menit'}
          >
            {breakActive ? `☕ Istirahat ${formatBreakTime(breakCountdown)}` : '☕ Istirahat 2m'}
          </button>
          <button
            type="button"
            className={`sm ${meetingActive ? 'ok' : 'ghost'}`}
            onClick={() => setManualMeeting((v) => !v)}
            title="Ajak seluruh agent naik ke Conference Room Lantai 3"
          >
            {meetingActive ? '● Rapat Aktif' : '👥 Rapat Lt.3'}
          </button>
          <button
            type="button"
            className={`sm ${camMode === 'rotate' ? 'active-pill' : 'ghost'}`}
            onClick={() => setCamMode((m) => (m === 'pan' ? 'rotate' : 'pan'))}
            title="Mode Putar Kamera (atau Shift+Drag / Klik Kanan)"
          >
            {camRotate !== 0 ? `🔄 ${Math.round(camRotate)}°` : '🔄 Putar'}
          </button>
          <button type="button" className="ghost sm" onClick={() => zoomBy(0.84)} title="Perbesar">+</button>
          <button type="button" className="ghost sm" onClick={() => zoomBy(1.18)} title="Perkecil">−</button>
          <button type="button" className="ghost sm" onClick={() => selectFloorFocus('all')} title="Reset Kamera">⟲</button>
        </div>
      </div>

      {/* ── 3-Story Isometric SVG Viewport ── */}
      <svg
        ref={svgRef}
        viewBox={`${viewBox.x.toFixed(1)} ${viewBox.y.toFixed(1)} ${viewBox.w.toFixed(1)} ${viewBox.h.toFixed(1)}`}
        role="img"
        aria-label="Kantor AI 3D Isometrik 3 Lantai"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onContextMenu={(e) => e.preventDefault()}
        style={{ cursor: isDragging ? 'grabbing' : camMode === 'rotate' ? 'ew-resize' : 'grab', touchAction: 'none' }}
      >
        <g transform={`rotate(${camRotate.toFixed(2)}, 560, 560)`}>
        {/* Floor 1: Executive, Management, Reception, Cafe */}
        <Floor1Executive
          time={animTime}
          clockHands={clockHands}
          floorEmployees={floor1Emps}
          layout={layout}
          walkStates={walkStates}
          meetingActive={meetingActive}
          cafeGuests={cafeGuests}
          onSelect={onSelect}
          onClickCafe={() => setInspector({ type: 'cafe' })}
          walkingAgentsOnFloor={walkingByFloor[1]}
        />

        {/* Staircase 1 -> 2 */}
        <StaircaseFlight fromFloor={1} toFloor={2} walkingAgentsOnFlight={walkingOnFlight12} />

        {/* Floor 2: Tech, Creative, Research, QA */}
        <Floor2Workspace
          time={animTime}
          floorEmployees={floor2Emps}
          layout={layout}
          walkStates={walkStates}
          meetingActive={meetingActive}
          onSelect={onSelect}
          walkingAgentsOnFloor={walkingByFloor[2]}
        />

        {/* Staircase 2 -> 3 */}
        <StaircaseFlight fromFloor={2} toFloor={3} walkingAgentsOnFlight={walkingOnFlight23} />

        {/* Floor 3: Main Conference Room, Collaboration, Presentation */}
        <Floor3Meeting
          time={animTime}
          boardNotes={notes}
          seatedAttendees={seatedAtConference}
          onSelect={onSelect}
          walkingAgentsOnFloor={walkingByFloor[3]}
        />

        {/* Elevator (rendered after all 3 floors so cab & passengers are never occluded) */}
        <OfficeElevator
          cabZ={elevSnap.cabZ}
          currentFloor={elevSnap.currentFloor}
          targetFloor={elevSnap.targetFloor}
          doorOpen={elevSnap.doorOpen}
          elevatorState={elevSnap.state}
          passengerCount={elevSnap.passengers.length}
          queueCount={elevSnap.queueCount}
          passengersInside={elevPassengerNodes}
          onClick={() => setInspector({ type: 'elevator' })}
        />

        {/* ── Boss Andre Name Pill (Floor 1 Executive Office) ── */}
        {(() => {
          const [bx, by] = PAbs(2.62, 1.31, FLOOR_Z[1]);
          const py = by - 76;
          return (
            <g className="pill">
              <rect x={bx - 58} y={py} width={116} height={20} rx={10} fill="#18224f" stroke="#f5b94a" strokeWidth="1.8" />
              <circle cx={bx - 47} cy={py + 10} r={3.6} fill="#f5b94a" />
              <text x={bx - 38} y={py + 13.5} fontSize="10.5" fontWeight="800" fill="#fff">Bos Andre</text>
              <rect x={bx + 8} y={py + 3} width={44} height={14} rx={7} fill="#f5b94a" />
              <text x={bx + 30} y={py + 13} textAnchor="middle" fontSize="9" fontWeight="800" fill="#18224f">BOS</text>
            </g>
          );
        })()}

        {/* ── Employee Name Pills & Speech Bubbles (Top Overlay) ── */}
        {employees.map((a) => {
          const id = a.id;
          const info = layout[id];
          if (!info) return null;
          const ws = walkStates[id];
          const wx = ws ? ws.x : info.seatX;
          const wy = ws ? ws.y : info.seatY;
          const wz = ws ? ws.absZ : info.absZ;
          const [sx, sy] = PAbs(wx, wy, wz);

          const isSeatedInMeeting = Boolean(ws?.inMeeting && !ws?.walking && !ws?.moving && ws.absZ >= FLOOR_Z[3] - 5);
          const meetingOffsets = [
            [-26, -18], // 0: back-left
            [0,   -34], // 1: back-center
            [30,  -18], // 2: back-right
            [44,   -2], // 3: right
            [28,    8], // 4: front-right
            [0,    18], // 5: front-center
            [-28,   8], // 6: front-left
            [-44,  -2], // 7: left
          ];
          const [mdx, mdy] = isSeatedInMeeting ? (meetingOffsets[info.meetingSeatIdx] || [0, 0]) : [0, 0];

          const nw = a.name.length * 6.2;
          const rw = a.role_title.length * 5.2 + 10;
          const w = nw + rw + 28;
          const x0 = sx + mdx - w / 2;
          const py = sy - (ws?.walking ? 72 : 76) + mdy;
          const sc = ST_COLORS[a.status] || '#f5b94a';

          const bubText = ws?.activityLabel || bubbles[id];
          const lines = wrapText(bubText);
          const bw = lines.length ? Math.max(...lines.map((l) => l.length)) * 6.0 + 18 : 0;
          const bh = lines.length ? lines.length * 14 + 9 : 0;
          // Clamp bubble within ISO world space (1240 wide) rather than moving viewBox
          const bx = Math.min(Math.max(sx + mdx - bw / 2, 10), 1200 - bw);
          const by = py - bh - 7;

          return (
            <g key={`ui-${id}`} className="ag" onClick={() => onSelect(id)}>
              <g className="pill">
                <rect
                  x={x0}
                  y={py}
                  width={w}
                  height={19}
                  rx={9.5}
                  fill="#0e1445"
                  stroke={selectedId === id ? '#f5b94a' : '#3a4aa8'}
                  strokeWidth={selectedId === id ? 2.2 : 1.3}
                />
                <circle cx={x0 + 10} cy={py + 9.5} r={3.5} fill={sc} />
                <text x={x0 + 18} y={py + 13} fontSize="10.5" fontWeight="700" fill="#fff">{a.name}</text>
                <rect x={x0 + 18 + nw + 4} y={py + 2.5} width={rw} height={14} rx={7} fill="#f5b94a" />
                <text x={x0 + 18 + nw + 4 + rw / 2} y={py + 12.5} textAnchor="middle" fontSize="9" fontWeight="700" fill="#1a1f4d">
                  {a.role_title}
                </text>
              </g>

              {lines.length > 0 && (
                <g>
                  <rect x={bx} y={by} width={bw} height={bh} rx={9} fill="#fff" />
                  <path d={`M${sx - 5} ${by + bh - 1}l5 7 5-7z`} fill="#fff" />
                  {lines.map((l, idx) => (
                    <text
                      key={idx}
                      x={bx + bw / 2}
                      y={by + 15 + idx * 14}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight="600"
                      fill="#1a1f4d"
                    >
                      {l}
                    </text>
                  ))}
                </g>
              )}
            </g>
          );
        })}
        </g>
      </svg>

      {/* ── Inspector Popover ── */}
      {inspector && (
        <div style={{
          position: 'absolute', top: 54, right: 12,
          background: 'var(--panel, #0e1445)',
          border: '1px solid var(--line, #3a4aa8)',
          borderRadius: 12, padding: '10px 14px',
          fontSize: 12, minWidth: 180, zIndex: 10,
          boxShadow: '0 4px 20px rgba(0,0,0,0.5)',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
            <b style={{ color: 'var(--acc, #f5b94a)' }}>
              {inspector.type === 'elevator' ? '🛗 Status Lift' : '☕ Office Cafe'}
            </b>
            <button className="ghost sm" style={{ padding: '1px 7px' }} onClick={() => setInspector(null)}>✕</button>
          </div>
          {inspector.type === 'elevator' ? (
            <>
              <div>Lantai: <b>Lt. {elevSnap.currentFloor}</b>{elevSnap.state === 'moving' ? ` → Lt.${elevSnap.targetFloor}` : ''}</div>
              <div>Status: <b style={{ color: elevSnap.state === 'idle' ? '#3ddc97' : '#f5b94a' }}>{elevSnap.state}</b></div>
              <div>Penumpang: <b>{elevSnap.passengers.length}/{ELEVATOR_CONFIG.capacity}</b></div>
              {elevSnap.queueCount > 0 && <div>Antrian: <b>{elevSnap.queueCount}</b></div>}
            </>
          ) : (
            <>
              {breakActive && (
                <div style={{ color: '#f5b94a', marginBottom: 4 }}>
                  Waktu istirahat: <b>{formatBreakTime(breakCountdown)}</b>
                </div>
              )}
              <div>Kursi terisi: <b>{cafeCount}/{CAFE_SEATS.length}</b></div>
              {cafeGuests.map((g, i) => (
                <div key={i} style={{ color: 'var(--mut, #8892c9)', cursor: 'pointer' }}
                  onClick={() => onSelect(g.emp.id)}>• {g.emp.name}</div>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}
