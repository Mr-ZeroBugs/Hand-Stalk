// A finger joint set is described as [spread, base, middle, tip] rotations in radians.
//  - spread: sideways fan at the knuckle (rotation around Z)
//  - base:   bend at the knuckle / MCP (rotation around X)
//  - middle: bend at the PIP joint
//  - tip:    bend at the DIP joint
// Positive bend values curl the finger toward the palm.

export type FingerName = "thumb" | "index" | "middle" | "ring" | "pinky"

export type FingerPose = [spread: number, base: number, middle: number, tip: number]

export type HandPose = {
    id: string
    name: string
    description: string
    fingers: Record<FingerName, FingerPose>
}

// Convenience presets for a single finger.
const straight = (spread = 0): FingerPose => [spread, 0, 0, 0]
const curled = (spread = 0): FingerPose => [spread, 1.5, 1.65, 1.4]
const halfCurled = (spread = 0): FingerPose => [spread, 0.85, 0.9, 0.6]

export const HAND_POSES: HandPose[] = [
    {
        id: "open",
        name: "สวัสดี / แบมือ",
        description: "Extended hand representing hand waves, greetings, and peace.",
        fingers: {
            thumb: [0.15, 0.1, 0.1, 0.1],
            index: straight(-0.22),
            middle: straight(-0.05),
            ring: straight(0.12),
            pinky: straight(0.32),
        },
    },
    {
        id: "fist",
        name: "กำมือ",
        description: "All fingers curled tightly into a fist pattern.",
        fingers: {
            thumb: [0.5, 0.7, 0.5, 0.4],
            index: curled(),
            middle: curled(),
            ring: curled(),
            pinky: curled(),
        },
    },
    {
        id: "point",
        name: "ชี้นิ้ว",
        description: "Index extended to point at objects or concepts.",
        fingers: {
            thumb: [0.5, 0.6, 0.5, 0.3],
            index: straight(-0.05),
            middle: curled(),
            ring: curled(),
            pinky: curled(),
        },
    },
    {
        id: "thumbs-up",
        name: "ยอดเยี่ยม",
        description: "Thumb raised upwards indicating excellence and success.",
        fingers: {
            thumb: [0.1, -0.1, 0, 0],
            index: curled(),
            middle: curled(),
            ring: curled(),
            pinky: curled(),
        },
    },
    {
        id: "victory",
        name: "ชูสองนิ้ว / สู้ๆ",
        description: "Victory sign showing peace, triumph, and fighting spirit.",
        fingers: {
            thumb: [0.5, 0.6, 0.5, 0.3],
            index: straight(-0.28),
            middle: straight(0.1),
            ring: curled(),
            pinky: curled(),
        },
    },
    {
        id: "rock",
        name: "ไอเลิฟยู",
        description: "Horns gesture representing music, love, and community support.",
        fingers: {
            thumb: [0.5, 0.7, 0.5, 0.4],
            index: straight(-0.15),
            middle: curled(),
            ring: curled(),
            pinky: straight(0.35),
        },
    },
    {
        id: "ok",
        name: "ตกลง / OK",
        description: "Ring formed with thumb and index fingers representing agreement.",
        fingers: {
            thumb: [0.55, 0.55, 0.6, 0.5],
            index: [-0.1, 0.85, 1.0, 0.7],
            middle: straight(0.05),
            ring: straight(0.15),
            pinky: straight(0.3),
        },
    },
]

export const SKIN_TONES = [
    { id: "light", name: "Light Cream", color: "#f3d3b8" },
    { id: "soft", name: "Soft Peach", color: "#e8bd9b" },
    { id: "tan", name: "Tan Sand", color: "#c18c67" },
    { id: "slate-neon", name: "Hologram Violet", color: "#a78bfa" }
] as const
