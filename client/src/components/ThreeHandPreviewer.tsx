import { Suspense } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, Environment, ContactShadows } from "@react-three/drei";
import { FbxHandModel } from "@/components/fbx-hand-model";
import { SKIN_TONES } from "@/lib/hand-poses";

export default function ThreeHandPreviewer() {
  return (
    <div className="relative h-full w-full select-none">
      <Suspense fallback={<div role="status" className="absolute inset-0 flex items-center justify-center text-sm text-slate-500">กำลังแสดงตัวอย่าง 3D...</div>}>
        <Canvas shadows camera={{ position: [0, 0.5, 8], fov: 36 }} dpr={[1, 1.5]} style={{ background: "transparent" }}>
          <ambientLight intensity={1.2} />
          <directionalLight position={[5, 8, 5]} intensity={1.6} castShadow />
          <directionalLight position={[-4, 2, -2]} intensity={0.4} />
          <FbxHandModel color={SKIN_TONES[0].color} scale={0.022} speed={1.1} position={[0, -2.3, 0]} />
          <ContactShadows position={[0, -2.3, 0]} opacity={0.25} scale={10} blur={2.8} far={4} />
          <Environment preset="studio" />
          <OrbitControls enablePan={false} enableZoom={false} enableRotate={false} autoRotate={false} target={[0, -0.4, 0]} />
        </Canvas>
      </Suspense>
    </div>
  );
}
