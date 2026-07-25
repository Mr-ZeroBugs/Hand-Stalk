"use client"

import { useRef } from "react"
import { useFrame } from "@react-three/fiber"
import { RoundedBox } from "@react-three/drei"
import type { Group } from "three"
import { MathUtils } from "three"
import type { FingerName, FingerPose, HandPose } from "@/lib/hand-poses"

type FingerAnatomy = {
    // knuckle anchor on the palm (x = across, y = up, z = depth)
    position: [number, number, number]
    // base orientation of the whole finger at rest
    baseRotation: [number, number, number]
    // lengths of the proximal, middle and distal segments
    segments: [number, number, number]
    radius: number
}

const FINGERS: Record<FingerName, FingerAnatomy> = {
    index: { position: [-0.72, 1.15, 0], baseRotation: [0, 0, 0.02], segments: [0.82, 0.5, 0.4], radius: 0.19 },
    middle: { position: [-0.24, 1.25, 0], baseRotation: [0, 0, 0], segments: [0.92, 0.58, 0.44], radius: 0.2 },
    ring: { position: [0.26, 1.18, 0], baseRotation: [0, 0, -0.02], segments: [0.84, 0.54, 0.42], radius: 0.19 },
    pinky: { position: [0.72, 1.02, 0], baseRotation: [0, 0, -0.05], segments: [0.62, 0.42, 0.36], radius: 0.155 },
    // The thumb sits low on the side and is rotated out and forward.
    thumb: { position: [-0.98, -0.05, 0.2], baseRotation: [0.5, 0, 1.05], segments: [0.7, 0.55, 0.46], radius: 0.24 },
}

const LERP = 0.18

function Segment({ length, radius, color }: { length: number; radius: number; color: string }) {
    return (
        <mesh position={[0, length / 2, 0]} castShadow receiveShadow>
            <capsuleGeometry args={[radius, length, 12, 16]} />
            <meshStandardMaterial color={color} roughness={0.5} metalness={0.05} />
        </mesh>
    )
}

function Knuckle({ radius, color }: { radius: number; color: string }) {
    return (
        <mesh castShadow receiveShadow>
            <sphereGeometry args={[radius * 1.02, 16, 16]} />
            <meshStandardMaterial color={color} roughness={0.5} metalness={0.05} />
        </mesh>
    )
}

function Finger({
    anatomy,
    target,
    color,
}: {
    anatomy: FingerAnatomy
    target: FingerPose
    color: string
}) {
    const base = useRef<Group>(null)
    const middle = useRef<Group>(null)
    const tip = useRef<Group>(null)
    const [seg0, seg1, seg2] = anatomy.segments

    useFrame(() => {
        const [spread, b, m, t] = target
        if (base.current) {
            base.current.rotation.x = MathUtils.lerp(base.current.rotation.x, b, LERP)
            base.current.rotation.z = MathUtils.lerp(base.current.rotation.z, spread, LERP)
        }
        if (middle.current) middle.current.rotation.x = MathUtils.lerp(middle.current.rotation.x, m, LERP)
        if (tip.current) tip.current.rotation.x = MathUtils.lerp(tip.current.rotation.x, t, LERP)
    })

    return (
        <group position={anatomy.position} rotation={anatomy.baseRotation}>
            <group ref={base}>
                <Knuckle radius={anatomy.radius} color={color} />
                <Segment length={seg0} radius={anatomy.radius} color={color} />
                <group ref={middle} position={[0, seg0, 0]}>
                    <Knuckle radius={anatomy.radius * 0.92} color={color} />
                    <Segment length={seg1} radius={anatomy.radius * 0.9} color={color} />
                    <group ref={tip} position={[0, seg1, 0]}>
                        <Knuckle radius={anatomy.radius * 0.82} color={color} />
                        <Segment length={seg2} radius={anatomy.radius * 0.78} color={color} />
                    </group>
                </group>
            </group>
        </group>
    )
}

export function HandModel({ pose, color }: { pose: HandPose; color: string }) {
    return (
        <group rotation={[-0.15, 0, 0]} position={[0, -0.6, 0]}>
            {/* Palm */}
            <RoundedBox args={[1.85, 2.1, 0.62]} radius={0.28} smoothness={4} position={[0, 0.15, 0]} castShadow receiveShadow>
                <meshStandardMaterial color={color} roughness={0.5} metalness={0.05} />
            </RoundedBox>

            {/* Wrist */}
            <mesh position={[0, -1.15, 0]} castShadow receiveShadow>
                <cylinderGeometry args={[0.62, 0.7, 0.9, 16]} />
                <meshStandardMaterial color={color} roughness={0.5} metalness={0.05} />
            </mesh>

            {/* Thenar mass at the base of the thumb for a fuller palm */}
            <mesh position={[-0.6, -0.15, 0.12]} castShadow receiveShadow>
                <sphereGeometry args={[0.5, 16, 16]} />
                <meshStandardMaterial color={color} roughness={0.5} metalness={0.05} />
            </mesh>

            {(Object.keys(FINGERS) as FingerName[]).map((name) => (
                <Finger key={name} anatomy={FINGERS[name]} target={pose.fingers[name]} color={color} />
            ))}
        </group>
    )
}
