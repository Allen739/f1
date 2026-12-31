import type { Circuit } from '../track/circuit.ts';

/**
 * Curated environment previews. Each shot parks the player's car at a point on the lap and frames it.
 * Shots can be placed in the car's local track frame (`back` metres behind, `side` to the right) or pinned
 * to explicit map coordinates (`cam` / `look`: map x, map y and height above the anchor's road).
 */
export type PreviewShot = {
  name: string;
  note: string;
  at: string;
  offset: number;
  back?: number;
  side?: number;
  height?: number;
  ahead?: number;
  lookSide?: number;
  lookHeight?: number;
  cam?: [number, number, number];
  look?: [number, number, number];
  fov: number;
  steer?: number;
};

export type PreviewView = {
  carX: number;
  carY: number;
  carH: number;
  heading: number;
  steer: number;
  camX: number;
  camY: number;
  camH: number;
  lookX: number;
  lookY: number;
  lookH: number;
  fov: number;
};

export const PREVIEW_SHOTS: Record<string, PreviewShot[]> = {
  'port-maren': [
    {
      name: 'Harbour cranes',
      note: 'Red dock cranes, moored yachts and the quay straight at the start of the lap.',
      at: 'Harbour Gate',
      offset: 85,
      back: -8.5,
      side: 3.2,
      height: 2.6,
      ahead: -14,
      lookSide: -10,
      lookHeight: 4.2,
      fov: 54,
    },
    {
      name: 'Headland Tunnel',
      note: 'The flat-out run through the lit tunnel beneath the headland.',
      at: 'Headland Tunnel',
      offset: 20,
      back: 8.5,
      side: -0.9,
      height: 1.5,
      ahead: 16,
      lookSide: 0,
      lookHeight: 0.9,
      fov: 56,
    },
    {
      name: 'Lighthouse Hairpin',
      note: 'The tight western hairpin, watched over by the headland lighthouse.',
      at: 'Lighthouse Hairpin',
      offset: 24,
      cam: [-748, -8, 3],
      look: [-828, -60, 16],
      fov: 50,
      steer: 0.32,
    },
    {
      name: 'Bell Square',
      note: 'Climbing into the old town, with the bell tower and domed church above Bell Square.',
      at: 'Bell Square',
      offset: -48,
      back: 11,
      side: 2.4,
      height: 2.5,
      ahead: 55,
      lookSide: -15,
      lookHeight: 12.5,
      fov: 48,
    },
  ],
  'estadio-sol': [
    {
      name: 'Stadium bowl',
      note: 'The floodlit bowl of Estadio Sol rising beyond the park circuit.',
      at: 'Pit Entry',
      offset: -60,
      cam: [80, -250, 55],
      look: [-20, -55, 6],
      fov: 50,
    },
    {
      name: 'East Sweep',
      note: 'The long east-side sweep past the park, with the city blocks beyond.',
      at: 'East Sweep',
      offset: -120,
      back: 10,
      side: 2.5,
      height: 2.8,
      ahead: 30,
      lookSide: -18,
      lookHeight: 4.5,
      fov: 50,
    },
    {
      name: 'North sweep',
      note: 'The sweeping north-west approach with the city skyline closing in behind the park circuit.',
      at: 'Floodlight',
      offset: -30,
      back: 8,
      side: -2.6,
      height: 2.2,
      ahead: 22,
      lookSide: 7,
      lookHeight: 2.4,
      fov: 50,
      steer: 0.22,
    },
    {
      name: 'Paddock straight',
      note: 'Team transporters and the park straight on the run back toward the start line.',
      at: 'Paddock Loop',
      offset: 246,
      cam: [-155, -335, 3.5],
      look: [-95, -270, 5.5],
      fov: 46,
    },
  ],
  'pinar-airfield': [
    {
      name: 'Base straight',
      note: 'Grid gantry, paddock garages and the timing tower beside the old runway.',
      at: 'start',
      offset: 10,
      cam: [165, -302, 2.2],
      look: [208, -280, 2.6],
      fov: 54,
    },
    {
      name: 'Runway End',
      note: 'The fast eastern left-hander where the circuit meets the main runway.',
      at: 'Runway End',
      offset: -40,
      back: 11.5,
      side: 2.5,
      height: 4.4,
      ahead: 32,
      lookSide: -12,
      lookHeight: 3.5,
      fov: 52,
      steer: 0.26,
    },
    {
      name: 'Cliff lighthouse',
      note: 'Lighthouse Turn on the cliff road, with the old harbour light above the sea.',
      at: 'Lighthouse Turn',
      offset: 20,
      cam: [-545, -225, 5],
      look: [-666, -286, 18],
      fov: 50,
    },
    {
      name: 'Coast Bend',
      note: 'The clifftop coast road sweeping back toward the airfield with the sea on the right.',
      at: 'Coast Bend',
      offset: 20,
      cam: [-485, -355, 5],
      look: [-420, -379, 2],
      fov: 52,
    },
  ],
};

export function previewShots(venueId: string): PreviewShot[] {
  return PREVIEW_SHOTS[venueId] ?? PREVIEW_SHOTS['port-maren'];
}

/** Where the preview camera, its aim point and the parked car sit for one shot. `still` stops the small wander. */
export function previewView(circuit: Circuit, shot: PreviewShot, time = 0, still = false): PreviewView {
  const anchor = shot.at === 'start' ? 0 : (circuit.names.find((n) => n.name === shot.at)?.s ?? 0);
  const p = circuit.point(circuit.wrap(anchor + shot.offset), 0),
    ch = Math.cos(p.heading),
    sh = Math.sin(p.heading);
  const wander = still ? 0 : Math.sin(time * 0.27) * 0.35,
    sway = still ? 0 : Math.cos(time * 0.19) * 0.28;
  let camX: number, camY: number, camH: number, lookX: number, lookY: number, lookH: number;
  if (shot.cam && shot.look) {
    camX = shot.cam[0];
    camY = shot.cam[1];
    camH = p.h + shot.cam[2];
    lookX = shot.look[0];
    lookY = shot.look[1];
    lookH = p.h + shot.look[2];
    // A slow sideways drift across the line of sight keeps a pinned shot alive without swinging the framing.
    const dx = lookX - camX,
      dy = lookY - camY,
      d = Math.hypot(dx, dy) || 1,
      drift = still ? 0 : Math.sin(time * 0.21) * 1.1;
    camX += (-dy / d) * drift;
    camY += (dx / d) * drift;
  } else {
    // Local track frame on the map: forward (ch, sh), right (sh, -ch). World z is -map y.
    const back = (shot.back ?? 8) + wander,
      side = (shot.side ?? 0) + sway;
    camX = p.x - ch * back + sh * side;
    camY = p.y - sh * back - ch * side;
    lookX = p.x + ch * (shot.ahead ?? 30) + sh * (shot.lookSide ?? 0);
    lookY = p.y + sh * (shot.ahead ?? 30) - ch * (shot.lookSide ?? 0);
    camH = p.h + (shot.height ?? 2.4);
    lookH = p.h + (shot.lookHeight ?? 1);
  }
  return {
    carX: p.x,
    carY: p.y,
    carH: p.h,
    heading: p.heading,
    steer: shot.steer ?? 0,
    camX,
    camY,
    camH,
    lookX,
    lookY,
    lookH,
    fov: shot.fov,
  };
}
