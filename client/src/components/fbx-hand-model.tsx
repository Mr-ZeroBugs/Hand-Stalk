"use client";

import { useEffect, useRef } from "react";
import { useFBX, useAnimations } from "@react-three/drei";
import * as THREE from "three";

export function FbxHandModel({
    color,
    scale = 0.03,
    speed = 1,
    position = [0, -2.5, 0]
}: {
    color: string;
    scale?: number;
    speed?: number;
    position?: [number, number, number];
}) {
    // Use FBX (known working) as primary source
    const fbx = useFBX("/waving_gesture.fbx");
    const groupRef = useRef<THREE.Group>(null);

    const { actions, names } = useAnimations(fbx.animations, groupRef);

    useEffect(() => {
        if (names.length > 0) {
            const action = actions[names[0]];
            if (action) {
                action.reset().fadeIn(0.3).play();
                action.setEffectiveTimeScale(speed);
            }
        }
    }, [names, actions, speed]);

    useEffect(() => {
        fbx.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
                const mesh = child as THREE.Mesh;
                mesh.castShadow = true;
                mesh.receiveShadow = true;
            }
        });
    }, [fbx]);

    return (
        <group ref={groupRef} dispose={null}>
            <primitive
                object={fbx}
                scale={scale}
                position={position}
                rotation={[0, 0, 0]}
            />
        </group>
    );
}
