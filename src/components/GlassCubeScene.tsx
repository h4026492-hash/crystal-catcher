import { useRef, useMemo, useState, useEffect, useCallback } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, MeshTransmissionMaterial, Environment, RoundedBox, ContactShadows } from '@react-three/drei';
import * as THREE from 'three';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

// ============================================
// SIMPLE HAND STATE
// ============================================
const handState = {
  x: 0,
  y: 0,
  detected: false,
  gesture: 'none' as 'none' | 'open' | 'fist' | 'pinch',
  pinchScale: 1,
};

// ============================================
// CLEAN HAND TRACKING
// ============================================
function useHandTracking(enabled: boolean) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const handLandmarkerRef = useRef<HandLandmarker | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const initialize = useCallback(async () => {
    try {
      const vision = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
      );

      handLandmarkerRef.current = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numHands: 1,
      });

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: 'user' },
      });

      videoRef.current = document.createElement('video');
      videoRef.current.srcObject = stream;
      videoRef.current.autoplay = true;
      videoRef.current.playsInline = true;

      await new Promise<void>((resolve) => {
        videoRef.current!.onloadeddata = () => resolve();
      });

      setIsReady(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Camera access denied');
    }
  }, []);

  const detect = useCallback(() => {
    if (!handLandmarkerRef.current || !videoRef.current || !isReady) return;

    const results = handLandmarkerRef.current.detectForVideo(
      videoRef.current,
      performance.now()
    );

    if (results.landmarks && results.landmarks.length > 0) {
      const landmarks = results.landmarks[0];
      const palm = landmarks[9];
      const thumbTip = landmarks[4];
      const indexTip = landmarks[8];

      // Position
      handState.x = (1 - palm.x) * 2 - 1;
      handState.y = palm.y * 2 - 1;
      handState.detected = true;

      // Pinch detection
      const pinchDist = Math.sqrt(
        Math.pow(thumbTip.x - indexTip.x, 2) +
        Math.pow(thumbTip.y - indexTip.y, 2)
      );

      // Fist detection
      const indexExtended = indexTip.y < landmarks[5].y;
      const middleExtended = landmarks[12].y < landmarks[9].y;

      if (pinchDist < 0.06) {
        handState.gesture = 'pinch';
        handState.pinchScale = 0.5 + pinchDist * 8;
      } else if (!indexExtended && !middleExtended) {
        handState.gesture = 'fist';
      } else {
        handState.gesture = 'open';
        handState.pinchScale = 1;
      }
    } else {
      handState.detected = false;
      handState.gesture = 'none';
    }

    requestAnimationFrame(detect);
  }, [isReady]);

  useEffect(() => {
    if (enabled) initialize();
    return () => {
      if (videoRef.current?.srcObject) {
        (videoRef.current.srcObject as MediaStream).getTracks().forEach(t => t.stop());
      }
    };
  }, [enabled, initialize]);

  useEffect(() => {
    if (enabled && isReady) detect();
  }, [enabled, isReady, detect]);

  return { isReady, error, videoRef };
}

// ============================================
// ELEGANT FLOATING PARTICLES
// ============================================
function FloatingParticles() {
  const pointsRef = useRef<THREE.Points>(null);
  const count = 50;

  const positions = useMemo(() => {
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const radius = 0.5 + Math.random() * 0.2;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI;
      pos[i3] = radius * Math.sin(phi) * Math.cos(theta);
      pos[i3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
      pos[i3 + 2] = radius * Math.cos(phi);
    }
    return pos;
  }, []);

  useFrame((state) => {
    if (!pointsRef.current) return;
    pointsRef.current.rotation.y = state.clock.elapsedTime * 0.03;
    pointsRef.current.rotation.x = Math.sin(state.clock.elapsedTime * 0.02) * 0.1;
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        size={0.02}
        color="#ffffff"
        transparent
        opacity={0.4}
        sizeAttenuation
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

// ============================================
// ELEGANT STRING
// ============================================
function SuspensionString() {
  const curve = useMemo(() => {
    return new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 3, 0),
      new THREE.Vector3(0.02, 2.4, 0),
      new THREE.Vector3(-0.01, 1.8, 0),
      new THREE.Vector3(0, 1.2, 0),
    ]);
  }, []);

  return (
    <mesh>
      <tubeGeometry args={[curve, 32, 0.006, 8, false]} />
      <meshStandardMaterial color="#cccccc" metalness={0.8} roughness={0.2} />
    </mesh>
  );
}

// ============================================
// PREMIUM GLASS CUBE
// ============================================
function GlassCube({ handControlEnabled, frozen }: { handControlEnabled: boolean; frozen: boolean }) {
  const groupRef = useRef<THREE.Group>(null);
  const targetRotation = useRef({ x: 0, y: 0 });
  const targetScale = useRef(1);

  useFrame((state) => {
    if (!groupRef.current || frozen) return;

    if (handControlEnabled && handState.detected) {
      // Smooth hand-controlled rotation
      targetRotation.current.y = handState.x * Math.PI * 0.4;
      targetRotation.current.x = handState.y * Math.PI * 0.25;
      
      // Pinch to scale
      if (handState.gesture === 'pinch') {
        targetScale.current = handState.pinchScale;
      } else {
        targetScale.current = 1;
      }
    } else {
      // Gentle auto-rotation
      const time = state.clock.elapsedTime;
      targetRotation.current.y = Math.sin(time * 0.1) * 0.15;
      targetRotation.current.x = Math.cos(time * 0.08) * 0.08;
      targetScale.current = 1;
    }

    // Smooth interpolation (easing)
    groupRef.current.rotation.y += (targetRotation.current.y - groupRef.current.rotation.y) * 0.06;
    groupRef.current.rotation.x += (targetRotation.current.x - groupRef.current.rotation.x) * 0.06;
    
    const scale = groupRef.current.scale.x + (targetScale.current - groupRef.current.scale.x) * 0.08;
    groupRef.current.scale.setScalar(scale);
  });

  return (
    <group ref={groupRef}>
      <RoundedBox args={[1.4, 1.4, 1.4]} radius={0.08} smoothness={4}>
        <MeshTransmissionMaterial
          backside
          samples={16}
          thickness={0.8}
          roughness={0.02}
          transmission={1}
          ior={1.5}
          chromaticAberration={0.015}
          anisotropy={0.02}
          distortion={0.02}
          distortionScale={0.05}
          temporalDistortion={0.01}
          attenuationDistance={1.5}
          attenuationColor="#f8fcff"
          color="#fafeff"
          envMapIntensity={0.6}
        />
      </RoundedBox>
      <FloatingParticles />
    </group>
  );
}

// ============================================
// WEBCAM PREVIEW (Minimal)
// ============================================
function WebcamPreview({ videoRef, isReady }: { videoRef: React.RefObject<HTMLVideoElement | null>; isReady: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!isReady || !videoRef.current || !canvasRef.current) return;

    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;

    const draw = () => {
      if (videoRef.current && canvasRef.current) {
        ctx.save();
        ctx.scale(-1, 1);
        ctx.drawImage(videoRef.current, -140, 0, 140, 105);
        ctx.restore();
      }
      requestAnimationFrame(draw);
    };
    draw();
  }, [isReady, videoRef]);

  if (!isReady) return null;

  return (
    <canvas
      ref={canvasRef}
      width={140}
      height={105}
      style={{
        position: 'absolute',
        bottom: '20px',
        left: '20px',
        borderRadius: '10px',
        border: '1px solid rgba(255,255,255,0.15)',
        opacity: 0.9,
      }}
    />
  );
}

// ============================================
// MAIN SCENE
// ============================================
export default function GlassCubeScene() {
  const [handControlEnabled, setHandControlEnabled] = useState(false);
  const [frozen, setFrozen] = useState(false);
  const { isReady, error, videoRef } = useHandTracking(handControlEnabled);

  // Fist = freeze
  useEffect(() => {
    if (!handControlEnabled) return;
    const interval = setInterval(() => {
      setFrozen(handState.gesture === 'fist');
    }, 100);
    return () => clearInterval(interval);
  }, [handControlEnabled]);

  return (
    <div style={{ 
      width: '100%', 
      height: '100vh', 
      background: 'linear-gradient(160deg, #0d0d0d 0%, #1a1a2e 50%, #0d0d0d 100%)',
      position: 'relative',
    }}>
      <Canvas
        camera={{ position: [0, 0, 4.5], fov: 40 }}
        gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true }}
        dpr={[1, 2]}
      >
        {/* Clean lighting */}
        <ambientLight intensity={0.3} />
        <directionalLight position={[5, 8, 5]} intensity={0.6} />
        <directionalLight position={[-5, 5, -5]} intensity={0.2} />
        <pointLight position={[0, 3, 3]} intensity={0.4} color="#e0f0ff" />

        {/* Subtle environment */}
        <Environment preset="studio" environmentIntensity={0.4} />

        {/* Scene elements */}
        <SuspensionString />
        <GlassCube handControlEnabled={handControlEnabled} frozen={frozen} />

        {/* Soft shadow */}
        <ContactShadows
          position={[0, -2, 0]}
          opacity={0.3}
          scale={5}
          blur={2}
          far={4}
        />

        {/* Controls when not using hands */}
        {!handControlEnabled && (
          <OrbitControls
            enablePan={false}
            enableZoom={false}
            autoRotate={false}
            rotateSpeed={0.5}
            maxPolarAngle={Math.PI / 1.6}
            minPolarAngle={Math.PI / 3}
          />
        )}
      </Canvas>

      {/* Minimal webcam preview */}
      {handControlEnabled && <WebcamPreview videoRef={videoRef} isReady={isReady} />}

      {/* Hand status indicator */}
      {handControlEnabled && isReady && (
        <div style={{
          position: 'absolute',
          bottom: '20px',
          left: '170px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '8px 14px',
          borderRadius: '20px',
          background: handState.detected 
            ? 'rgba(34, 197, 94, 0.2)' 
            : 'rgba(255, 255, 255, 0.1)',
          border: `1px solid ${handState.detected ? 'rgba(34, 197, 94, 0.4)' : 'rgba(255,255,255,0.1)'}`,
          color: handState.detected ? '#4ade80' : 'rgba(255,255,255,0.5)',
          fontSize: '0.8rem',
          fontWeight: 500,
        }}>
          <div style={{
            width: '8px',
            height: '8px',
            borderRadius: '50%',
            background: handState.detected ? '#4ade80' : 'rgba(255,255,255,0.3)',
          }} />
          {handState.detected ? (
            handState.gesture === 'fist' ? '✊ Frozen' :
            handState.gesture === 'pinch' ? '🤏 Scaling' : '✋ Tracking'
          ) : 'Show hand'}
        </div>
      )}

      {/* Toggle button */}
      <button
        onClick={() => setHandControlEnabled(!handControlEnabled)}
        style={{
          position: 'absolute',
          top: '24px',
          right: '24px',
          padding: '12px 20px',
          borderRadius: '12px',
          border: 'none',
          background: handControlEnabled
            ? 'linear-gradient(135deg, #6366f1, #8b5cf6)'
            : 'rgba(255,255,255,0.08)',
          color: 'white',
          fontSize: '0.9rem',
          fontWeight: 600,
          cursor: 'pointer',
          transition: 'all 0.3s ease',
          backdropFilter: 'blur(10px)',
        }}
      >
        {handControlEnabled ? '🖐️ Hand Control' : '🖱️ Enable Hands'}
      </button>

      {/* Screenshot button */}
      <button
        onClick={() => {
          const canvas = document.querySelector('canvas');
          if (canvas) {
            const link = document.createElement('a');
            link.download = `glass-cube-${Date.now()}.png`;
            link.href = canvas.toDataURL('image/png');
            link.click();
          }
        }}
        style={{
          position: 'absolute',
          top: '80px',
          right: '24px',
          padding: '10px 16px',
          borderRadius: '10px',
          border: 'none',
          background: 'rgba(255,255,255,0.08)',
          color: 'white',
          fontSize: '0.85rem',
          cursor: 'pointer',
          backdropFilter: 'blur(10px)',
        }}
      >
        📸 Capture
      </button>

      {/* Error display */}
      {error && (
        <div style={{
          position: 'absolute',
          top: '24px',
          left: '24px',
          padding: '12px 16px',
          borderRadius: '10px',
          background: 'rgba(239, 68, 68, 0.2)',
          border: '1px solid rgba(239, 68, 68, 0.4)',
          color: '#f87171',
          fontSize: '0.85rem',
        }}>
          ⚠️ {error}
        </div>
      )}

      {/* Minimal instructions */}
      <div style={{
        position: 'absolute',
        bottom: '24px',
        right: '24px',
        color: 'rgba(255,255,255,0.35)',
        fontSize: '0.75rem',
        textAlign: 'right',
        fontFamily: 'system-ui, sans-serif',
      }}>
        {handControlEnabled ? (
          <>
            <div>✋ Move hand → Rotate</div>
            <div>✊ Fist → Freeze</div>
            <div>🤏 Pinch → Scale</div>
          </>
        ) : (
          <div>Drag to rotate</div>
        )}
      </div>

      {/* Loading state */}
      {handControlEnabled && !isReady && !error && (
        <div style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          color: 'rgba(255,255,255,0.7)',
          fontSize: '0.95rem',
          textAlign: 'center',
        }}>
          <div style={{ fontSize: '2rem', marginBottom: '12px' }}>🖐️</div>
          Loading camera...
        </div>
      )}
    </div>
  );
}
