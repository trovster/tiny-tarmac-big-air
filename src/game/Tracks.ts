/** A track is a closed loop of corners: [x, z, radius of the middle of the track], in metres, east and south. */
export type Corner = [x: number, z: number, radius: number]
export type Light = 'morning' | 'noon' | 'sunset' | 'grey' | 'rain' | 'night'
export type Place = 'farm' | 'quarry' | 'beach' | 'forest' | 'valley' | 'stadium'
/** What the tyres are on. */
export type Ground = 'dirt' | 'sand' | 'mud' | 'water'
/** A patch of mud or water: which straight, how far along it (m), metres right of the middle, and its length and width (m). */
export type Patch = [kind: 'mud' | 'water', straight: number, at: number, right: number, length: number, width: number]
/**
 * Something to jump off. `table` has a flat top, `double` has a hole in the middle, `triple` has two, `drop` is a long climb and a longer
 * way down, `whoops` are short bumps in a row and `rollers` are bigger ones.
 */
export type Kind = 'table' | 'double' | 'triple' | 'drop' | 'whoops' | 'rollers'
/** Which straight, how far along it the climb starts (m), how high it is (m), and from the lip to the way down (m), or how many bumps. */
export type JumpDef = [kind: Kind, straight: number, at: number, high: number, gap: number]
export interface TrackDef {
  id: string; name: string
  place: Place
  light: Light
  laps: number
  /** From the middle of the track to its edge (m). The start is wider, so that everybody fits behind the gate. */
  half: number
  /** What it's made of, and how well that grips today, 1 = dry. */
  ground: 'dirt' | 'sand'; grip: number
  /** The start line, from the first corner along the first straight (m). */
  start: number
  corners: Corner[]
  /** Straight 0 runs from the start line to the first bend, and straight n from the nth bend to the next. */
  jumps: JumpDef[]
  patches: Patch[]
}

export const TRACKS: TrackDef[] = [
  {
    id: 'molehill', name: 'Molehill', place: 'farm', light: 'morning', laps: 3, half: 5.6, ground: 'dirt', grip: 1, start: 62,
    corners: [[-120, 62, 18], [116, 62, 18], [116, 8, 16], [-14, 8, 16], [-14, -52, 16], [-120, -52, 18]],
    jumps: [['table', 0, 62, 1.9, 12], ['table', 2, 20, 2.3, 16], ['rollers', 4, 14, 1, 3], ['table', 5, 18, 2, 12]],
    patches: [['mud', 1, 9, 2.6, 9, 4]],
  },
  {
    id: 'deep-end', name: 'Deep End', place: 'quarry', light: 'noon', laps: 3, half: 5.6, ground: 'dirt', grip: 1, start: 62,
    corners: [[128, -70, 18], [-108, -70, 18], [-108, -14, 17], [40, -14, 17], [40, 44, 17], [-60, 44, 17], [-60, 92, 15], [128, 92, 20]],
    jumps: [['double', 0, 60, 2.2, 17], ['drop', 2, 12, 4.6, 9], ['table', 4, 16, 2.1, 14], ['rollers', 6, 18, 1, 3], ['double', 6, 82, 2.4, 20], ['table', 7, 34, 2.4, 18]],
    patches: [['water', 6, 68, -2.6, 8, 4.4]],
  },
  {
    id: 'bucket-and-spade', name: 'Bucket & Spade', place: 'beach', light: 'sunset', laps: 3, half: 5.8, ground: 'sand', grip: 1, start: 62,
    corners: [[-130, 60, 19], [130, 60, 19], [130, 4, 17], [24, 4, 17], [-10, -48, 17], [-68, -48, 17], [-130, -6, 18]],
    jumps: [['whoops', 0, 54, 0.6, 7], ['table', 0, 124, 2, 14], ['double', 2, 18, 2.3, 18]  , ['table', 5, 12, 1.9, 12]],
    patches: [['water', 3, 10, 2.4, 9, 4.6], ['water', 6, 12, -2.6, 9, 4]],
  },
  {
    id: 'timber', name: 'Timber', place: 'forest', light: 'grey', laps: 3, half: 5.4, ground: 'dirt', grip: 0.97, start: 60,
    corners: [[118, 72, 17], [-112, 72, 17], [-112, 16, 16], [-6, 16, 16], [-6, -36, 16], [-112, -36, 16], [-112, -90, 17], [118, -90, 18]],
    jumps: [['double', 0, 58, 2.3, 18], ['table', 2, 16, 2.2, 15], ['whoops', 4, 16, 0.6, 7], ['triple', 6, 24, 2.5, 25], ['rollers', 6, 100, 1.1, 4], ['double', 7, 22, 2.3, 18], ['table', 7, 80, 2, 13]],
    patches: [['mud', 3, 6, -2.4, 9, 4], ['mud', 5, 7, 2.4, 9, 4]],
  },
  {
    id: 'wet-weekend', name: 'Wet Weekend', place: 'valley', light: 'rain', laps: 3, half: 5.6, ground: 'dirt', grip: 0.9, start: 60,
    corners: [[-126, -72, 18], [122, -72, 18], [122, -16, 17], [10, -16, 17], [10, 38, 17], [122, 38, 17], [122, 94, 18], [-126, 94, 20]],
    jumps: [['table', 0, 58, 2.2, 15], ['drop', 0, 100, 3.6, 9], ['double', 2, 16, 2.2, 17], ['table', 4, 16, 2.2, 14], ['drop', 6, 18, 4.8, 9], ['double', 6, 106, 2.4, 19], ['table', 6, 162, 2.2, 14], ['rollers', 7, 18, 1.1, 3], ['table', 7, 72, 2.3, 16]],
    patches: [['mud', 1, 8, 2.6, 10, 4], ['water', 3, 7, 0, 7, 11], ['mud', 5, 8, -2.4, 10, 4.4], ['water', 7, 62, 2.4, 7, 5]],
  },
  {
    id: 'lights-out', name: 'Lights Out', place: 'stadium', light: 'night', laps: 3, half: 5.4, ground: 'dirt', grip: 1, start: 58,
    corners: [[104, 62, 16], [-104, 62, 16], [-104, 12, 15], [66, 12, 15], [66, -34, 15], [-104, -34, 15], [-104, -84, 16], [104, -84, 18]],
    jumps: [['triple', 0, 52, 2.5, 25], ['whoops', 2, 14, 0.62, 8], ['double', 2, 84, 2.4, 19], ['double', 4, 14, 2.4, 19], ['table', 4, 76, 2.3, 16], ['triple', 6, 22, 2.6, 26], ['whoops', 6, 100, 0.62, 7], ['table', 7, 18, 2.2, 14], ['double', 7, 68, 2.2, 17]],
    patches: [],
  },
]
