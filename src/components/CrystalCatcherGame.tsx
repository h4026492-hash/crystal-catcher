import { useRef, useState, useEffect, useCallback, useMemo } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { MeshTransmissionMaterial, RoundedBox, Environment, Text, Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { motion, AnimatePresence } from 'framer-motion';
// @ts-ignore
import { Gem, Trophy, Gamepad2, Heart, Award, Sparkles as SparklesIcon, Zap } from 'lucide-react';

// ============================================
export type Difficulty = 'easy' | 'normal' | 'hard' | 'extreme';

export const DIFFICULTY_SETTINGS: Record<Difficulty, {
  lives: number;
  gracePeriod: number;
  cubeSize: number;
  baseFallSpeed: number;
  spawnInterval: number;
  centerBias: number;
  speedIncreasePerLevel: number;
  spawnDecreasePerLevel: number;
  hitboxBonus: number;
  xpPerLevel: number;
  label: string;
  emoji: string;
  color: string;
}> = {
  easy: { lives: 5, gracePeriod: 4, cubeSize: 2.4, baseFallSpeed: 0.9, spawnInterval: 1800, centerBias: 0.6, speedIncreasePerLevel: 0.03, spawnDecreasePerLevel: 30, hitboxBonus: 0.25, xpPerLevel: 250, label: 'Easy', emoji: '😊', color: '#4caf50' },
  normal: { lives: 3, gracePeriod: 2, cubeSize: 2.0, baseFallSpeed: 1.2, spawnInterval: 1400, centerBias: 0.4, speedIncreasePerLevel: 0.05, spawnDecreasePerLevel: 50, hitboxBonus: 0.1, xpPerLevel: 400, label: 'Normal', emoji: '😎', color: '#2196f3' },
  hard: { lives: 2, gracePeriod: 1, cubeSize: 1.8, baseFallSpeed: 1.5, spawnInterval: 1100, centerBias: 0.2, speedIncreasePerLevel: 0.08, spawnDecreasePerLevel: 60, hitboxBonus: 0, xpPerLevel: 600, label: 'Hard', emoji: '😤', color: '#ff9800' },
  extreme: { lives: 1, gracePeriod: 0, cubeSize: 1.6, baseFallSpeed: 1.8, spawnInterval: 900, centerBias: 0, speedIncreasePerLevel: 0.1, spawnDecreasePerLevel: 70, hitboxBonus: -0.1, xpPerLevel: 1000, label: 'Extreme', emoji: '💀', color: '#f44336' },
};

// ============================================
// BASE CONFIGURATION
// ============================================
const CONFIG = {
  CUBE_SIZE: 2.5,
  CRYSTAL_SIZE: 0.28,
  BASE_FALL_SPEED: 0.8,
  SPAWN_INTERVAL_BASE: 2000,
  MAX_LIVES: 5,
  GRACE_PERIOD: 5,
  XP_PER_LEVEL: 300,
  MAX_LEVEL: 20,
  
  // Spring physics for cube
  SPRING_STIFFNESS: 0.08,
  SPRING_DAMPING: 0.75,
  CUBE_RANGE_X: 3.5,
  CUBE_RANGE_Y: 3,
  
  // Spawning
  SPAWN_CENTER_BIAS: 0.6,
};

// Crystal types with unlock levels
const CRYSTAL_TYPES = [
  { name: 'Quartz', color: '#e0e0e0', emissive: '#9e9e9e', points: 10, probability: 0.4, unlockLevel: 1, tier: 'common' },
  { name: 'Sapphire', color: '#2196f3', emissive: '#1565c0', points: 25, probability: 0.25, unlockLevel: 1, tier: 'common' },
  { name: 'Emerald', color: '#4caf50', emissive: '#2e7d32', points: 40, probability: 0.18, unlockLevel: 2, tier: 'uncommon' },
  { name: 'Ruby', color: '#e91e63', emissive: '#ad1457', points: 75, probability: 0.10, unlockLevel: 3, tier: 'rare' },
  { name: 'Amethyst', color: '#9c27b0', emissive: '#6a1b9a', points: 100, probability: 0.05, unlockLevel: 5, tier: 'epic' },
  { name: 'Diamond', color: '#00bcd4', emissive: '#0097a7', points: 200, probability: 0.015, unlockLevel: 7, tier: 'legendary' },
  { name: 'Prismatic', color: '#ff9800', emissive: '#f57c00', points: 500, probability: 0.005, unlockLevel: 10, tier: 'mythic' },
];

// Power-ups
const POWER_UPS = {
  MAGNET: { name: 'Magnet', icon: '🧲', color: '#9c27b0', duration: 6000, description: 'Attracts crystals' },
  SLOWMO: { name: 'Slow-Mo', icon: '⏱️', color: '#00bcd4', duration: 5000, description: 'Slows time' },
  DOUBLE: { name: '2x Points', icon: '✨', color: '#ffc107', duration: 8000, description: 'Double score' },
  SHIELD: { name: 'Shield', icon: '🛡️', color: '#4caf50', duration: 10000, description: 'No life loss' },
  EXTRALIFE: { name: '+1 Life', icon: '❤️', color: '#f44336', duration: 0, description: 'Adds 1 life' },
};

// Achievements
const ACHIEVEMENTS = [
  { id: 'first_catch', name: 'First Catch!', icon: '🎯', description: 'Catch your first crystal', requirement: (s: GameStats) => s.totalCaught >= 1 },
  { id: 'combo_5', name: 'Combo Master', icon: '🔥', description: 'Reach 5x combo', requirement: (s: GameStats) => s.maxCombo >= 5 },
  { id: 'combo_10', name: 'Unstoppable', icon: '⚡', description: 'Reach 10x combo', requirement: (s: GameStats) => s.maxCombo >= 10 },
  { id: 'score_1000', name: 'Rising Star', icon: '⭐', description: 'Score 1,000 points', requirement: (s: GameStats) => s.highScore >= 1000 },
  { id: 'score_5000', name: 'Crystal King', icon: '👑', description: 'Score 5,000 points', requirement: (s: GameStats) => s.highScore >= 5000 },
  { id: 'level_5', name: 'Dedicated', icon: '🏆', description: 'Reach level 5', requirement: (s: GameStats) => s.level >= 5 },
  { id: 'catch_100', name: 'Collector', icon: '💎', description: 'Catch 100 crystals total', requirement: (s: GameStats) => s.totalCaught >= 100 },
  { id: 'legendary', name: 'Legendary Find', icon: '🌟', description: 'Catch a Diamond crystal', requirement: (s: GameStats) => s.legendariesCaught >= 1 },
];

// ============================================
// TYPES
// ============================================
interface Crystal {
  id: number;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  rotation: THREE.Euler;
  rotationSpeed: THREE.Vector3;
  type: typeof CRYSTAL_TYPES[0];
  active: boolean;
  scale: number;
  pattern?: 'normal' | 'zigzag' | 'spiral' | 'fast';
}

interface PowerUpState {
  type: keyof typeof POWER_UPS | null;
  timeLeft: number;
  active: boolean;
}

interface PopEffect {
  id: number;
  position: THREE.Vector3;
  points: number;
  color: string;
  tier: string;
  life: number;
}

interface Particle {
  id: number;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  color: string;
  life: number;
  size: number;
}

interface GameStats {
  totalCaught: number;
  totalMissed: number;
  maxCombo: number;
  highScore: number;
  highScores: Record<Difficulty, number>;
  level: number;
  legendariesCaught: number;
  totalXP: number;
  achievements: string[];
}

interface GameState {
  score: number;
  combo: number;
  lives: number;
  level: number;
  xp: number;
  xpToNext: number;
  isPlaying: boolean;
  isPaused: boolean;
  gameOver: boolean;
  powerUp: PowerUpState;
  showLevelUp: boolean;
  newAchievement: string | null;
  gameStartTime: number;
  isGracePeriod: boolean;
  difficulty: Difficulty;
  elapsedTime: number;
}

// Hand state with spring physics
let handState = {
  targetX: 0,
  targetY: 0,
  currentX: 0,
  currentY: 0,
  velocityX: 0,
  velocityY: 0,
  detected: false,
};

function resetHandState() {
  handState = {
    targetX: 0,
    targetY: 0,
    currentX: 0,
    currentY: 0,
    velocityX: 0,
    velocityY: 0,
    detected: false,
  };

}

// ============================================
// SPRING PHYSICS UTILITY
// ============================================
function updateSpring() {
  // Spring force
  const forceX = (handState.targetX - handState.currentX) * CONFIG.SPRING_STIFFNESS;
  const forceY = (handState.targetY - handState.currentY) * CONFIG.SPRING_STIFFNESS;
  
  // Apply force to velocity
  handState.velocityX += forceX;
  handState.velocityY += forceY;
  
  // Apply damping
  handState.velocityX *= CONFIG.SPRING_DAMPING;
  handState.velocityY *= CONFIG.SPRING_DAMPING;
  
  // Update position
  handState.currentX += handState.velocityX;
  handState.currentY += handState.velocityY;
}

// ============================================
// SINGLETON HAND TRACKING MANAGER
// ============================================
class HandTrackingManager {
  private static instance: HandTrackingManager | null = null;
  private handLandmarker: HandLandmarker | null = null;
  private video: HTMLVideoElement | null = null;
  private stream: MediaStream | null = null;
  private animationFrameId: number | null = null;
  private isInitialized = false;
  private isRunning = false;
  private onReadyCallback: (() => void) | null = null;
  private onErrorCallback: ((error: string) => void) | null = null;

  private constructor() {}

  static getInstance(): HandTrackingManager {
    if (!HandTrackingManager.instance) {
      HandTrackingManager.instance = new HandTrackingManager();
    }
    return HandTrackingManager.instance;
  }

  async initialize(onReady: () => void, onError: (error: string) => void) {
    this.onReadyCallback = onReady;
    this.onErrorCallback = onError;

    if (this.isInitialized) {
      this.start();
      onReady();
      return;
    }

    try {
      const vision = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
      );

      this.handLandmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
                numHands: 1,
        minHandDetectionConfidence: 0.6,
        minHandPresenceConfidence: 0.6,
      });

      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 1280, height: 720, facingMode: 'user' },
      });

      this.video = document.createElement('video');
      this.video.srcObject = this.stream;
      this.video.autoplay = true;
      this.video.playsInline = true;

      await new Promise<void>((resolve) => {
        this.video!.onloadeddata = () => resolve();
      });

      this.isInitialized = true;
      this.start();
      onReady();
    } catch (err) {
      onError('Camera access required. Please allow camera permissions.');
    }
  }

  private detect = () => {
    if (!this.isRunning || !this.handLandmarker || !this.video) return;

    try {
      const results = this.handLandmarker.detectForVideo(this.video, performance.now());

      if (results.landmarks && results.landmarks.length > 0) {
        const palm = results.landmarks[0][9];
        handState.targetX = (1 - palm.x) * 2 - 1;
        handState.targetY = palm.y * 2 - 1;
        handState.detected = true;
      } else {
        handState.detected = false;
      }

      updateSpring();
    } catch (e) {
      // Ignore detection errors
    }

    this.animationFrameId = requestAnimationFrame(this.detect);
  };

  start() {
    if (this.isRunning || !this.isInitialized) return;
    this.isRunning = true;
    this.detect();
  }

  stop() {
    this.isRunning = false;
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }

  getVideo(): HTMLVideoElement | null {
    return this.video;
  }

  isReady(): boolean {
    return this.isInitialized;
  }

  dispose() {
    this.stop();
    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop());
      this.stream = null;
    }
    if (this.handLandmarker) {
      this.handLandmarker.close();
      this.handLandmarker = null;
    }
    this.video = null;
    this.isInitialized = false;
    HandTrackingManager.instance = null;
  }
}

// ============================================
// AUDIO SYSTEM
// ============================================
class AudioSystem {
  private static instance: AudioSystem | null = null;
  private ctx: AudioContext | null = null;

  private constructor() {}

  static getInstance(): AudioSystem {
    if (!AudioSystem.instance) {
      AudioSystem.instance = new AudioSystem();
    }
    return AudioSystem.instance;
  }

  private getContext(): AudioContext {
    if (!this.ctx || this.ctx.state === 'closed') {
      this.ctx = new AudioContext();
    }
    return this.ctx;
  }

  playCatch(tier: string) {
    try {
      const ctx = this.getContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      
      const freqs: Record<string, number> = {
        common: 440, uncommon: 523, rare: 659, epic: 784, legendary: 880, mythic: 1047,
      };

      
      osc.frequency.value = freqs[tier] || 440;
      osc.type = tier === 'mythic' ? 'triangle' : 'sine';
      
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.2);
      
      osc.start();
      osc.stop(ctx.currentTime + 0.2);
    } catch (e) {}
  }

  playCombo(combo: number) {
    try {
      const ctx = this.getContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      
      osc.frequency.value = 300 + combo * 50;
      osc.type = 'square';
      
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.15);
      
      osc.start();
      osc.stop(ctx.currentTime + 0.15);
    } catch(e) {}
  }

  playMiss() {
    try {
      const ctx = this.getContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      
      osc.frequency.value = 150;
      osc.type = 'sawtooth';
      
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
      
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    } catch (e) {}
  }

  playLevelUp() {
    try {
      const ctx = this.getContext();
      [523, 659, 784, 1047].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.frequency.value = freq;
        osc.type = 'sine';
        const startTime = ctx.currentTime + i * 0.1;
        gain.gain.setValueAtTime(0.15, startTime);
        gain.gain.exponentialRampToValueAtTime(0.01, startTime + 0.2);
        osc.start(startTime);
        osc.stop(startTime + 0.2);
      });
    } catch (e) {}
  }

  playPowerUp() {
    try {
      const ctx = this.getContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.setValueAtTime(400, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(800, ctx.currentTime + 0.15);
      osc.type = 'sine';
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.2);
      osc.start();
      osc.stop(ctx.currentTime + 0.2);
    } catch (e) {}
  }

  playExtraLife() {
    try {
      const ctx = this.getContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.setValueAtTime(800, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1200, ctx.currentTime + 0.1);
      osc.type = 'sine';
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.2);
      osc.start();
      osc.stop(ctx.currentTime + 0.2);
    } catch (e) {}
  }
}

const audio = AudioSystem.getInstance();

// ============================================
// PARTICLE EXPLOSION
// ============================================
function ParticleExplosion({ particles }: { particles: Particle[] }) {
  const pointsRef = useRef<THREE.Points>(null);

  const { positions, colors, sizes } = useMemo(() => {
    const pos = new Float32Array(particles.length * 3);
    const col = new Float32Array(particles.length * 3);
    const siz = new Float32Array(particles.length);

    particles.forEach((p, i) => {
      pos[i * 3] = p.position.x;
      pos[i * 3 + 1] = p.position.y;
      pos[i * 3 + 2] = p.position.z;

      const color = new THREE.Color(p.color);
      col[i * 3] = color.r;
      col[i * 3 + 1] = color.g;
      col[i * 3 + 2] = color.b;

      siz[i] = p.size * p.life;
    });

    return { positions: pos, colors: col, sizes: siz };

  }, [particles]);

  useFrame((_, delta) => {
    if (!pointsRef.current) return;

    const posAttr = pointsRef.current.geometry.attributes.position;
    const sizeAttr = pointsRef.current.geometry.attributes.size;

    particles.forEach((p, i) => {
      if (p.life <= 0) return;

      p.velocity.y -= 5 * delta;
      p.position.add(p.velocity.clone().multiplyScalar(delta));
      p.life -= delta * 2;

      posAttr.array[i * 3] = p.position.x;
      posAttr.array[i * 3 + 1] = p.position.y;
      posAttr.array[i * 3 + 2] = p.position.z;
      sizeAttr.array[i] = p.size * Math.max(0, p.life);
    });

    posAttr.needsUpdate = true;
    sizeAttr.needsUpdate = true;
  });

  if (particles.length === 0) return null;

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
        <bufferAttribute attach="attributes-size" args={[sizes, 1]} />
      </bufferGeometry>
      <pointsMaterial
        size={0.1}
        vertexColors
        transparent
        opacity={0.8}
        blending={THREE.AdditiveBlending}
        sizeAttenuation
      />
    </points>
  );
}

// ============================================
// POP SCORE EFFECT
// ============================================
function PopScoreEffect({ effect }: { effect: PopEffect }) {
  const groupRef = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    
    effect.position.y += delta * 2.5;
    effect.life -= delta * 1.2;
    
    groupRef.current.position.copy(effect.position);
    groupRef.current.scale.setScalar(1 + (1 - effect.life) * 0.5);
  });

  if (effect.life <= 0) return null;

  const tierColors: Record<string, string> = {
    common: '#ffffff',
    uncommon: '#4caf50',
    rare: '#e91e63',
    epic: '#9c27b0',
    legendary: '#00bcd4',
    mythic: '#ff9800',
  };

  return (
    <group ref={groupRef} position={effect.position}>
      <Text
        fontSize={effect.tier === 'mythic' ? 0.6 : 0.4}
        color={tierColors[effect.tier] || '#ffffff'}
        anchorX="center"
        anchorY="middle"
        fontWeight={700}
        outlineWidth={0.03}
        outlineColor="#000000"
        fillOpacity={effect.life}
      >
        +{effect.points}
      </Text>
    </group>
  );
}

// ============================================
// CRYSTAL COMPONENT
// ============================================
function Crystal({
  crystal,
  cubePosition,
  cubeSize,
  hitboxBonus,
  onCatch,
  onMiss,
  magnetActive,
  slowMoActive,
  elapsedTime,
}: {
  crystal: Crystal;
  cubePosition: React.MutableRefObject<THREE.Vector3>;
  cubeSize: number;
  hitboxBonus: number;
  onCatch: (crystal: Crystal) => void;
  onMiss: () => void;
  magnetActive: boolean;
  slowMoActive: boolean;
  elapsedTime: number;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const glowRef = useRef<THREE.PointLight>(null);

  useFrame((state, delta) => {
    if (!meshRef.current || !crystal.active) return;

    const speed = slowMoActive ? 0.3 : 1;

    // Apply pattern-based movement
    if (crystal.pattern === 'zigzag') {
      crystal.velocity.x = Math.sin(state.clock.elapsedTime * 5) * 2;
    } else if (crystal.pattern === 'spiral') {
      const t = state.clock.elapsedTime * 2;
      crystal.velocity.x = Math.cos(t) * 1.5;
      crystal.velocity.z = Math.sin(t) * 0.5;
    }

    // Gravity
    crystal.velocity.y -= 4 * delta * speed;

    // Magnet effect
    if (magnetActive) {
      const dir = cubePosition.current.clone().sub(crystal.position).normalize();
      crystal.velocity.add(dir.multiplyScalar(delta * 8));
    }

    // Update position
    crystal.position.add(crystal.velocity.clone().multiplyScalar(delta * speed));

    // Rotation
    crystal.rotation.x += crystal.rotationSpeed.x * delta * speed;
    crystal.rotation.y += crystal.rotationSpeed.y * delta * speed;
    crystal.rotation.z += crystal.rotationSpeed.z * delta * speed;

    // Pulse scale for rare crystals
    if (crystal.type.tier !== 'common') {
      crystal.scale = 1 + Math.sin(Date.now() * 0.01) * 0.1;
    }

    meshRef.current.position.copy(crystal.position);
    meshRef.current.rotation.copy(crystal.rotation);
    meshRef.current.scale.setScalar(crystal.scale);

    // Update glow
    if (glowRef.current) {
      glowRef.current.position.copy(crystal.position);
    }

    // Collision detection
    const hitbox = cubeSize / 2 + hitboxBonus;
    const cubePos = cubePosition.current;

    if (
      crystal.position.x > cubePos.x - hitbox &&
      crystal.position.x < cubePos.x + hitbox &&
      crystal.position.y > cubePos.y - hitbox &&
      crystal.position.y < cubePos.y + hitbox &&
      crystal.position.z > cubePos.z - hitbox &&
      crystal.position.z < cubePos.z + hitbox
    ) {
      crystal.active = false;
      onCatch(crystal);
    }

    // Missed
    if (crystal.position.y < -7) {
      crystal.active = false;
      onMiss();
    }
  });

  if (!crystal.active) return null;

  const isSpecial = crystal.type.tier !== 'common' && crystal.type.tier !== 'uncommon';

  return (
    <group>
      <mesh ref={meshRef} castShadow>
        <octahedronGeometry args={[CONFIG.CRYSTAL_SIZE, 0]} />
        <meshStandardMaterial
          color={crystal.type.color}
          emissive={crystal.type.emissive}
          emissiveIntensity={isSpecial ? 0.8 : 0.4}
          metalness={0.9}
          roughness={0.1}
          envMapIntensity={1}
        />
      </mesh>
      
      {/* Glow for special crystals */}
      {isSpecial && (
        <pointLight
          ref={glowRef}
          color={crystal.type.emissive}
          intensity={1}
          distance={2}
          decay={2}
        />
      )}
      
      {/* Sparkles for legendary+ */}
      {(crystal.type.tier === 'legendary' || crystal.type.tier === 'mythic') && (
        <Sparkles
          count={20}
          scale={0.8}
          size={2}
          speed={0.5}
          color={crystal.type.color}
          position={crystal.position}
        />
      )}
    </group>
  );
}

// ============================================
// POWER-UP ITEM
// ============================================
function PowerUpItem({
  position,
  type,
  onCollect,
  cubePosition,
  cubeSize,
}: {
  position: THREE.Vector3;
  type: keyof typeof POWER_UPS;
  onCollect: (type: keyof typeof POWER_UPS) => void;
  cubePosition: React.MutableRefObject<THREE.Vector3>;
  cubeSize: number;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const [collected, setCollected] = useState(false);

  useFrame((state, delta) => {
    if (!meshRef.current || collected) return;

    position.y -= delta * 1.5;
    meshRef.current.position.copy(position);
    meshRef.current.rotation.y += delta * 2;

    // Floating bob
    meshRef.current.position.y += Math.sin(state.clock.elapsedTime * 3) * 0.1;

    // Collision
    const dist = position.distanceTo(cubePosition.current);
    if (dist < cubeSize / 2 + 0.3) {
      setCollected(true);
      onCollect(type);
    }

    if (position.y < -7) {
      setCollected(true);
    }
  });

  if (collected) return null;

  const powerUp = POWER_UPS[type];

  return (
    <group>
      <mesh ref={meshRef} position={position}>
        <boxGeometry args={[0.5, 0.5, 0.5]} />
        <meshStandardMaterial
          color={powerUp.color}
          emissive={powerUp.color}
          emissiveIntensity={0.5}
          metalness={0.5}
          roughness={0.2}
        />
      </mesh>
      <pointLight position={position} color={powerUp.color} intensity={1} distance={2} />
    </group>
  );
}

// ============================================
// PLAYER CUBE
// ============================================
function PlayerCube({
  cubePosition,
  cubeSize,
  powerUp,
  combo,
  isGracePeriod,
}: {
  cubePosition: React.MutableRefObject<THREE.Vector3>;
  cubeSize: number;
  powerUp: PowerUpState;
  combo: number;
  isGracePeriod: boolean;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const glowRef = useRef<THREE.PointLight>(null);

  useFrame((state) => {
    if (!groupRef.current) return;

    // Use spring physics position
    groupRef.current.position.x = handState.currentX * CONFIG.CUBE_RANGE_X;
    groupRef.current.position.y = -handState.currentY * CONFIG.CUBE_RANGE_Y;

    cubePosition.current.copy(groupRef.current.position);

    // Combo glow effect
    if (glowRef.current) {
      const intensity = Math.min(combo / 10, 1) * 2;
      glowRef.current.intensity = intensity + Math.sin(state.clock.elapsedTime * 5) * 0.3;
    }

    // Subtle rotation based on movement
    groupRef.current.rotation.x = handState.velocityY * 0.5;
    groupRef.current.rotation.z = -handState.velocityX * 0.5;
    // Grace period pulse effect
    if (isGracePeriod) {
      const pulse = Math.sin(state.clock.elapsedTime * 8) * 0.05 + 1;
      groupRef.current.scale.setScalar(pulse);
    } else {
      groupRef.current.scale.setScalar(1);
    }
  });

  const cubeColor = powerUp.active ? POWER_UPS[powerUp.type!]?.color || '#e3f2fd' : '#e3f2fd';
  const edgeColor = isGracePeriod ? '#4caf50' : (combo >= 5 ? (combo >= 10 ? '#ff9800' : '#ffc107') : '#64b5f6');

  return (
    <group ref={groupRef}>
      {/* Main cube */}
      <RoundedBox args={[cubeSize, cubeSize, cubeSize]} radius={0.2} smoothness={4}>
        <MeshTransmissionMaterial
          backside
          samples={16}
          thickness={0.4}
          roughness={0.02}
          transmission={1}
          ior={1.5}
          chromaticAberration={powerUp.active || isGracePeriod ? 0.08 : 0.03}
          distortion={powerUp.active ? 0.02 : 0}
          attenuationDistance={2}
          attenuationColor={cubeColor}
          color={cubeColor}
          envMapIntensity={0.8}
        />
      </RoundedBox>

      {/* Edge glow */}
      <lineSegments>
        <edgesGeometry args={[new THREE.BoxGeometry(cubeSize, cubeSize, cubeSize)]} />
        <lineBasicMaterial color={edgeColor} transparent opacity={0.8} />
      </lineSegments>

      {/* Inner glow */}
      <pointLight ref={glowRef} color={edgeColor} intensity={0.5} distance={3} />

      {/* Power-up effect */}
      {powerUp.active && (
        <Sparkles
          count={30}
          scale={cubeSize * 1.5}
          size={3}
          speed={1}
          color={POWER_UPS[powerUp.type!]?.color || '#ffffff'}
        />
      )}

      {/* Grace period shield effect */}
      {isGracePeriod && (
        <Sparkles count={40} scale={cubeSize * 1.5} size={3} speed={1.5} color="#4caf50" />
      )}
    </group>
  );
}

// ============================================
// GAME SCENE
// ============================================
function GameScene({
  gameState,
  setGameState,
  stats,
  setStats,
  level,
  difficultySettings,
}: {
  gameState: GameState;
  setGameState: React.Dispatch<React.SetStateAction<GameState>>;
  stats: GameStats;
  setStats: React.Dispatch<React.SetStateAction<GameStats>>;
  level: number;
  difficultySettings: typeof DIFFICULTY_SETTINGS.normal;
}) {
  const [crystals, setCrystals] = useState<Crystal[]>([]);
  const [particles, setParticles] = useState<Particle[]>([]);
  const [popEffects, setPopEffects] = useState<PopEffect[]>([]);
  const [powerUpItems, setPowerUpItems] = useState<{ id: number; position: THREE.Vector3; type: keyof typeof POWER_UPS }[]>([]);
  
  const cubePosition = useRef(new THREE.Vector3(0, 0, 0));
  const nextId = useRef(0);
  const elapsedRef = useRef(0);

  const cubeSize = difficultySettings.cubeSize;
  const hitboxBonus = difficultySettings.hitboxBonus;
  const currentFallSpeed = difficultySettings.baseFallSpeed + (level - 1) * difficultySettings.speedIncreasePerLevel;
  const currentSpawnInterval = Math.max(400, difficultySettings.spawnInterval - (level - 1) * difficultySettings.spawnDecreasePerLevel);

  // Update elapsed time
  useEffect(() => {
    if (!gameState.isPlaying) return;
    const interval = setInterval(() => {
      elapsedRef.current += 0.1;
    }, 100);
    return () => clearInterval(interval);
  }, [gameState.isPlaying]);

  // Get available crystal types based on level
  const availableTypes = useMemo(() => {
    return CRYSTAL_TYPES.filter((t) => t.unlockLevel <= level);
  }, [level]);

  // Update grace period
  useEffect(() => {
    if (!gameState.isPlaying) return;
    
    const checkGrace = setInterval(() => {
      const elapsed = (Date.now() - gameState.gameStartTime) / 1000;
      if (elapsed >= difficultySettings.gracePeriod && gameState.isGracePeriod) {
        setGameState(prev => ({ ...prev, isGracePeriod: false }));
      }
    }, 500);

    return () => clearInterval(checkGrace);
  }, [gameState.isPlaying, gameState.gameStartTime, gameState.isGracePeriod, difficultySettings.gracePeriod, setGameState]);

  // Spawn crystals
  useEffect(() => {
    if (!gameState.isPlaying || gameState.isPaused) return;

    // Wait 2 seconds before spawning first crystal
    const startDelay = setTimeout(() => {
      const spawn = () => {
        // Random type
        let type = availableTypes[0];
        const rand = Math.random();
        let cumulative = 0;
        const totalProb = availableTypes.reduce((sum, t) => sum + t.probability, 0);

        for (const t of availableTypes) {
          cumulative += t.probability / totalProb;
          if (rand <= cumulative) {
            type = t;
            break;
          }
        }

        // Spawn position (biased toward center for easier catching)
        let spawnX: number;
        if (Math.random() < difficultySettings.centerBias) {
          spawnX = (Math.random() - 0.5) * 3;
        } else {
          spawnX = (Math.random() - 0.5) * 7;
        }

        // Pattern based on level
        let pattern: Crystal['pattern'] = 'normal';
        if (level >= 5 && Math.random() < 0.15) pattern = 'zigzag';
        if (level >= 8 && Math.random() < 0.1) pattern = 'spiral';
        if (level >= 10 && Math.random() < 0.1) pattern = 'fast';

        const speedMultiplier = pattern === 'fast' ? 1.5 : 1;

        const crystal: Crystal = {
          id: nextId.current++,
          position: new THREE.Vector3(spawnX, 7, (Math.random() - 0.5) * 2),
          velocity: new THREE.Vector3((Math.random() - 0.5) * 0.5, -currentFallSpeed * speedMultiplier, 0),
          rotation: new THREE.Euler(Math.random() * Math.PI * 2, Math.random() * Math.PI * 2, Math.random() * Math.PI * 2),
          rotationSpeed: new THREE.Vector3((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3),
          type,
          active: true,
          scale: 1,
          pattern,
        };

        setCrystals((prev) => [...prev.slice(-30), crystal]);

        // Chance to spawn power-up
        const powerUpChance = gameState.difficulty === 'extreme' ? 0.03 : gameState.difficulty === 'hard' ? 0.04 : 0.05;
        if (Math.random() < powerUpChance) {
          const types = Object.keys(POWER_UPS) as (keyof typeof POWER_UPS)[];
          const powerUpType = types[Math.floor(Math.random() * types.length)];
          
          setPowerUpItems((prev) => [
            ...prev.slice(-5),
            {
              id: nextId.current++,
              position: new THREE.Vector3((Math.random() - 0.5) * 6, 7, 0),
              type: powerUpType,
            },
          ]);
        }
      };

      const interval = setInterval(spawn, currentSpawnInterval);
      return () => clearInterval(interval);
    }, 1500);

    return () => clearTimeout(startDelay);
  }, [gameState.isPlaying, gameState.isPaused, level, availableTypes, currentFallSpeed, currentSpawnInterval, difficultySettings.centerBias, gameState.difficulty]);

  // Cleanup
  useEffect(() => {
    const cleanup = setInterval(() => {
      setCrystals((prev) => prev.filter((c) => c.active));
      setParticles((prev) => prev.filter((p) => p.life > 0));
      setPopEffects((prev) => prev.filter((e) => e.life > 0));
      setPowerUpItems((prev) => prev.filter((p) => p.position.y > -7));
    }, 500);

    return () => clearInterval(cleanup);
  }, []);

  // Handle catch
  const handleCatch = useCallback((crystal: Crystal) => {
    const multiplier = gameState.powerUp.type === 'DOUBLE' && gameState.powerUp.active ? 2 : 1;
    const comboMultiplier = 1 + Math.floor(gameState.combo / 5) * 0.5;
    const points = Math.round(crystal.type.points * multiplier * comboMultiplier);

    // Play sound
    audio.playCatch(crystal.type.tier);
    if (gameState.combo > 0 && gameState.combo % 5 === 0) {
      audio.playCombo(gameState.combo);
    }

    // Create particles
    const newParticles: Particle[] = [];
    for (let i = 0; i < 15; i++) {
      newParticles.push({
        id: nextId.current++,
        position: crystal.position.clone(),
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 4,
          Math.random() * 3 + 1,
          (Math.random() - 0.5) * 4
        ),
        color: crystal.type.color,
        life: 1,
        size: 0.1 + Math.random() * 0.1,
      });
    }
    setParticles((prev) => [...prev.slice(-60), ...newParticles]);

    // Pop effect
    setPopEffects((prev) => [
      ...prev.slice(-10),
      {
        id: nextId.current++,
        position: crystal.position.clone(),
        points,
        color: crystal.type.color,
        tier: crystal.type.tier,
        life: 1,
      },
    ]);

    // Update game state
    setGameState((prev) => {
      const newXP = prev.xp + points;
      const levelUp = newXP >= prev.xpToNext;

      if (levelUp) {
        audio.playLevelUp();
      }

      return {
        ...prev,
        score: prev.score + points,
        combo: prev.combo + 1,
        xp: levelUp ? newXP - prev.xpToNext : newXP,
        level: levelUp ? prev.level + 1 : prev.level,
        xpToNext: levelUp ? Math.round(prev.xpToNext * 1.3) : prev.xpToNext,
        showLevelUp: levelUp,
      };

    });

    // Update stats
    setStats((prev) => ({
      ...prev,
      totalCaught: prev.totalCaught + 1,
      maxCombo: Math.max(prev.maxCombo, gameState.combo + 1),
      legendariesCaught:
        crystal.type.tier === 'legendary' || crystal.type.tier === 'mythic'
          ? prev.legendariesCaught + 1
          : prev.legendariesCaught,
    }));
  }, [gameState.combo, gameState.powerUp, setGameState, setStats]);

  // Handle miss
  const handleMiss = useCallback(() => {
    if (gameState.isGracePeriod) return;
    if (gameState.powerUp.type === 'SHIELD' && gameState.powerUp.active) return;

    audio.playMiss();

    setGameState((prev) => {
      const newLives = prev.lives - 1;
      return {
        ...prev,
        lives: newLives,
        combo: 0,
        gameOver: newLives <= 0,
      };

    });

    setStats((prev) => ({
      ...prev,
      totalMissed: prev.totalMissed + 1,
    }));
  }, [gameState.powerUp, setGameState, setStats]);

  // Handle power-up collection
  const handlePowerUp = useCallback((type: keyof typeof POWER_UPS) => {
    if (type === 'EXTRALIFE') {
      audio.playExtraLife();
      setGameState((prev) => ({
        ...prev,
        lives: Math.min(prev.lives + 1, CONFIG.MAX_LIVES + 2),
      }));
    } else {
      audio.playPowerUp();
      setGameState((prev) => ({
        ...prev,
        powerUp: {
          type,
          timeLeft: POWER_UPS[type].duration,
          active: true,
        },
      }));
    }
  }, [setGameState]);

  // Power-up timer
  useEffect(() => {
    if (!gameState.powerUp.active || !gameState.isPlaying) return;

    const interval = setInterval(() => {
      setGameState((prev) => {
        const newTime = prev.powerUp.timeLeft - 100;
        if (newTime <= 0) {
          return { ...prev, powerUp: { type: null, timeLeft: 0, active: false } };

        }
        return { ...prev, powerUp: { ...prev.powerUp, timeLeft: newTime } };

      });
    }, 100);

    return () => clearInterval(interval);
  }, [gameState.powerUp.active, gameState.isPlaying, setGameState]);

  return (
    <>
      {/* Lighting */}
      <ambientLight intensity={0.4} />
      <directionalLight position={[5, 10, 5]} intensity={1.2} castShadow />
      <directionalLight position={[-5, 5, -5]} intensity={0.5} />
      <pointLight position={[0, 5, 5]} intensity={0.8} color="#90caf9" />

      {/* Slow-mo effect - darken edges */}
      {gameState.powerUp.type === 'SLOWMO' && gameState.powerUp.active && (
        <fog attach="fog" args={['#0a0a0a', 8, 15]} />
      )}

      {/* Environment */}
      <Environment preset="night" environmentIntensity={0.3} />

      {/* Background sparkles */}
      <Sparkles count={100} scale={20} size={1} speed={0.2} color="#4fc3f7" opacity={0.3} />

      {/* Player */}
      <PlayerCube cubePosition={cubePosition} cubeSize={cubeSize} powerUp={gameState.powerUp} combo={gameState.combo} isGracePeriod={gameState.isGracePeriod} />

      {/* Crystals */}
      {crystals.map((crystal) => (
        <Crystal
          key={crystal.id}
          crystal={crystal}
          cubePosition={cubePosition}
          cubeSize={cubeSize}
          hitboxBonus={hitboxBonus}
          elapsedTime={elapsedRef.current}
          onCatch={handleCatch}
          onMiss={handleMiss}
          magnetActive={gameState.powerUp.type === 'MAGNET' && gameState.powerUp.active}
          slowMoActive={gameState.powerUp.type === 'SLOWMO' && gameState.powerUp.active}
        />
      ))}

      {/* Power-up items */}
      {powerUpItems.map((item) => (
        <PowerUpItem
          key={item.id}
          position={item.position}
          type={item.type}
          onCollect={handlePowerUp}
          cubePosition={cubePosition}
          cubeSize={cubeSize}
        />
      ))}

      {/* Particles */}
      <ParticleExplosion particles={particles} />

      {/* Pop effects */}
      {popEffects.map((effect) => (
        <PopScoreEffect key={effect.id} effect={effect} />
      ))}
    </>
  );
}

// ============================================
// UI COMPONENTS
// ============================================

// Modern Glass Card
const GlassCard = ({ children, style, onClick }: { children: React.ReactNode; style?: React.CSSProperties; onClick?: (e: React.MouseEvent<HTMLDivElement>) => void }) => (
  <motion.div
    onClick={onClick}
    initial={{ opacity: 0, y: 10 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.4 }}
    style={{
      background: 'rgba(15, 23, 42, 0.4)',
      backdropFilter: 'blur(24px)',
      WebkitBackdropFilter: 'blur(24px)',
      borderRadius: '24px',
      border: '1px solid rgba(255, 255, 255, 0.08)',
      boxShadow: '0 16px 40px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.1)',
      ...style,
    }}
  >
    {children}
  </motion.div>
);

// Difficulty Select
function DifficultySelect({ onSelect }: { onSelect: (d: Difficulty) => void }) {
  const getIcon = (diff: string) => {
    switch (diff) {
      case 'easy': return <SparklesIcon size={18} />;
      case 'normal': return <Gamepad2 size={18} />;
      case 'hard': return <Zap size={18} />;
      case 'extreme': return <Award size={18} />;
      default: return <Gamepad2 size={18} />;
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem', width: '100%', maxWidth: '320px' }}>
      {(Object.keys(DIFFICULTY_SETTINGS) as Difficulty[]).map((diff, i) => {
        const settings = DIFFICULTY_SETTINGS[diff];
        return (
          <motion.button
            key={diff}
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.1 * i, duration: 0.3 }}
            onClick={() => onSelect(diff)}
            whileHover={{ scale: 1.02, backgroundColor: `${settings.color}30`, borderColor: settings.color, boxShadow: `0 0 20px ${settings.color}40` }}
            whileTap={{ scale: 0.98 }}
            style={{
              padding: '1rem 1.2rem',
              fontSize: '1.05rem',
              fontWeight: 700,
              border: `1px solid ${settings.color}40`,
              borderRadius: '16px',
              background: `${settings.color}15`,
              color: 'white',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              transition: 'all 0.3s ease',
              backdropFilter: 'blur(10px)',
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ color: settings.color }}>{getIcon(diff)}</span>
              {settings.label}
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.85rem', opacity: 0.8, color: '#f87171' }}>
              <Heart size={14} fill="currentColor" /> ×{settings.lives}
            </span>
          </motion.button>
        );
      })}
    </div>
  );
}

// HUD
function GameHUD({ gameState, stats, difficultySettings }: { gameState: GameState; stats: GameStats; difficultySettings: typeof DIFFICULTY_SETTINGS.normal }) {
  return (
    <>
      {/* Top bar */}
      <GlassCard
        style={{
          position: 'absolute',
          top: '1rem',
          left: '50%',
          transform: 'translateX(-50%)',
          padding: '1rem 2rem',
          display: 'flex',
          gap: '2rem',
          alignItems: 'center',
        }}
      >
        {/* Lives */}
        <div style={{ display: 'flex', gap: '4px' }}>
          {Array.from({ length: Math.min(gameState.lives, 7) }).map((_, i) => (
            <span
              key={i}
              style={{
                fontSize: '1.5rem',
                opacity: i < gameState.lives ? 1 : 0.3,
                filter: i < gameState.lives ? 'none' : 'grayscale(1)',
              }}
            >
              ❤️
            </span>
          ))}
          {gameState.lives > 7 && <span style={{ fontSize: '0.9rem' }}>+{gameState.lives - 7}</span>}
        </div>

        {/* Score */}
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '0.7rem', opacity: 0.6, textTransform: 'uppercase' }}>Score</div>
          <div style={{ fontSize: '1.8rem', fontWeight: 900, color: '#ffd54f' }}>{gameState.score.toLocaleString()}</div>
        </div>

        {/* Level */}
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '0.7rem', opacity: 0.6, textTransform: 'uppercase' }}>Level</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>{gameState.level}</div>
        </div>
        
        {/* Difficulty indicator */}
        <div 
          style={{ 
            padding: '0.4rem 0.6rem', 
            borderRadius: '8px', 
            background: difficultySettings.color + '40',
            fontSize: '0.7rem',
            fontWeight: 800,
          }}
        >
          {difficultySettings.emoji} {difficultySettings.label}
        </div>
      </GlassCard>

      {/* XP Bar */}
      <div
        style={{
          position: 'absolute',
          top: '5.5rem',
          left: '50%',
          transform: 'translateX(-50%)',
          width: '300px',
        }}
      >
        <div
          style={{
            height: '6px',
            background: 'rgba(255, 255, 255, 0.1)',
            borderRadius: '3px',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${(gameState.xp / gameState.xpToNext) * 100}%`,
              background: 'linear-gradient(90deg, #667eea, #764ba2)',
              borderRadius: '3px',
              transition: 'width 0.3s ease',
            }}
          />
        </div>
        <div style={{ fontSize: '0.65rem', textAlign: 'center', marginTop: '4px', opacity: 0.5 }}>
          {gameState.xp} / {gameState.xpToNext} XP
        </div>
      </div>

      {/* Grace Period Indicator */}
      {gameState.isGracePeriod && (
        <GlassCard
          style={{
            position: 'absolute',
            top: '8rem',
            left: '50%',
            transform: 'translateX(-50%)',
            padding: '0.4rem 1rem',
            background: 'rgba(76, 175, 80, 0.3)',
            border: '2px solid #4caf50',
          }}
        >
          <span style={{ fontSize: '0.9rem', fontWeight: 600 }}>
            🛡️ PROTECTED ZONE
          </span>
        </GlassCard>
      )}

      {/* Combo */}
      {gameState.combo >= 3 && !gameState.isGracePeriod && (
        <GlassCard
          style={{
            position: 'absolute',
            top: '8rem',
            left: '50%',
            transform: 'translateX(-50%)',
            padding: '0.5rem 1.5rem',
            background: gameState.combo >= 10 ? 'rgba(255, 152, 0, 0.3)' : 'rgba(255, 193, 7, 0.2)',
            border: `2px solid ${gameState.combo >= 10 ? '#ff9800' : '#ffc107'}`,
          }}
        >
          <span style={{ fontSize: '1.5rem', fontWeight: 900 }}>🔥 {gameState.combo}x COMBO</span>
        </GlassCard>
      )}

      {/* Power-up indicator */}
      {gameState.powerUp.active && (
        <GlassCard
          style={{
            position: 'absolute',
            top: '1rem',
            left: '1rem',
            padding: '0.8rem 1.2rem',
            background: `${POWER_UPS[gameState.powerUp.type!].color}33`,
            borderColor: POWER_UPS[gameState.powerUp.type!].color,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ fontSize: '1.5rem' }}>{POWER_UPS[gameState.powerUp.type!].icon}</span>
            <div>
              <div style={{ fontSize: '0.8rem', fontWeight: 700 }}>{POWER_UPS[gameState.powerUp.type!].name}</div>
              <div style={{ fontSize: '0.7rem', opacity: 0.7 }}>{(gameState.powerUp.timeLeft / 1000).toFixed(1)}s</div>
            </div>
          </div>
        </GlassCard>
      )}
    </>
  );
}

// Level Up Animation
function LevelUpOverlay({ level, onComplete }: { level: number; onComplete: () => void }) {
  useEffect(() => {
    const timeout = setTimeout(onComplete, 2000);
    return () => clearTimeout(timeout);
  }, [onComplete]);

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0, 0, 0, 0.7)',
        animation: 'fadeIn 0.3s ease',
        zIndex: 100,
      }}
    >
      <div style={{ textAlign: 'center', animation: 'scaleIn 0.5s ease' }}>
        <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>🎉</div>
        <div style={{ fontSize: '1.5rem', opacity: 0.8 }}>LEVEL UP!</div>
        <div
          style={{
            fontSize: '5rem',
            fontWeight: 900,
            background: 'linear-gradient(135deg, #667eea, #764ba2)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
          }}
        >
          {level}
        </div>
      </div>
    </div>
  );
}

// Main Menu
function MainMenu({ onStart, stats }: { onStart: (d: Difficulty) => void; stats: GameStats }) {
  const [showAchievements, setShowAchievements] = useState(false);

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'linear-gradient(135deg, #020617, #0f172a, #1e1b4b)',
        fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
        color: 'white',
        overflow: 'hidden',
      }}
    >
      {/* Animated modern background */}
      <motion.div
        animate={{
          background: [
            'radial-gradient(circle at 20% 30%, rgba(99, 102, 241, 0.15), transparent 50%), radial-gradient(circle at 80% 70%, rgba(168, 85, 247, 0.15), transparent 50%)',
            'radial-gradient(circle at 80% 30%, rgba(168, 85, 247, 0.15), transparent 50%), radial-gradient(circle at 20% 70%, rgba(99, 102, 241, 0.15), transparent 50%)',
            'radial-gradient(circle at 20% 30%, rgba(99, 102, 241, 0.15), transparent 50%), radial-gradient(circle at 80% 70%, rgba(168, 85, 247, 0.15), transparent 50%)',
          ],
        }}
        transition={{ duration: 10, repeat: Infinity, ease: 'linear' }}
        style={{ position: 'absolute', inset: 0, zIndex: 0 }}
      />

      <div style={{ position: 'relative', zIndex: 1, width: '100%', maxWidth: '800px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        
        {/* Title */}
        <motion.div 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
          style={{ textAlign: 'center', marginBottom: '3rem' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px', marginBottom: '8px' }}>
            <Gem size={42} color="#a78bfa" />
            <h1
              style={{
                fontSize: '4.5rem',
                fontWeight: 900,
                letterSpacing: '-0.04em',
                margin: 0,
                background: 'linear-gradient(135deg, #a78bfa, #c084fc, #f472b6)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                lineHeight: 1.1,
                textShadow: '0 10px 30px rgba(167, 139, 250, 0.3)',
              }}
            >
              Crystal Catcher
            </h1>
          </div>
          <p style={{ fontSize: '1.2rem', color: '#94a3b8', margin: 0, fontWeight: 500 }}>
            Master the elements. Catch the energy.
          </p>
        </motion.div>

        {/* Dynamic Layout for Stats & Controls */}
        <div style={{ display: 'flex', gap: '3rem', alignItems: 'flex-start', justifyContent: 'center', width: '100%', flexWrap: 'wrap' }}>
          
          {/* Controls Column */}
          <motion.div 
            initial={{ opacity: 0, x: -30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.2, duration: 0.5 }}
            style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', flex: 1, minWidth: '300px', alignItems: 'center' }}
          >
            <DifficultySelect onSelect={onStart} />
            
            <motion.button
              whileHover={{ scale: 1.05, backgroundColor: 'rgba(255, 255, 255, 0.1)' }}
              whileTap={{ scale: 0.95 }}
              onClick={() => setShowAchievements(true)}
              style={{
                padding: '0.8rem 1.5rem',
                fontSize: '1rem',
                fontWeight: 600,
                border: '1px solid rgba(255, 255, 255, 0.15)',
                borderRadius: '50px',
                background: 'rgba(255, 255, 255, 0.03)',
                color: '#e2e8f0',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                backdropFilter: 'blur(10px)',
              }}
            >
              <Trophy size={18} color="#fbbf24" />
              Achievements ({stats.achievements.length}/{ACHIEVEMENTS.length})
            </motion.button>
          </motion.div>

          {/* Stats & Info Column */}
          <motion.div 
            initial={{ opacity: 0, x: 30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.3, duration: 0.5 }}
            style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', flex: 1, minWidth: '300px' }}
          >
            <GlassCard style={{ padding: '1.5rem', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
              <div>
                <div style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600 }}>Top Score</div>
                <div style={{ fontSize: '2rem', fontWeight: 900, color: '#fbbf24', lineHeight: 1.2 }}>
                  {Math.max(...Object.values(stats.highScores || { normal: 0 })).toLocaleString()}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600 }}>Level</div>
                <div style={{ fontSize: '2rem', fontWeight: 900, color: '#e2e8f0', lineHeight: 1.2 }}>{stats.level}</div>
              </div>
              <div style={{ gridColumn: '1 / -1', borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '1rem' }}>
                <div style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600 }}>Total Collected</div>
                <div style={{ fontSize: '1.5rem', fontWeight: 700, color: '#38bdf8' }}>{stats.totalCaught} <span style={{fontSize: '1rem', color:'#94a3b8', fontWeight: 500}}>crystals</span></div>
              </div>
            </GlassCard>

            <GlassCard style={{ padding: '1.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600, color: '#cbd5e1', marginBottom: '1rem' }}>
                <Gamepad2 size={18} /> How to Play
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem', fontSize: '0.9rem', color: '#94a3b8' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><div style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#60a5fa' }} /> Move your hand to control the cube</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><div style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#c084fc' }} /> Catch crystals to score points</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><div style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#fbbf24' }} /> Build combos for score multipliers</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><div style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#f472b6' }} /> Level up to unlock rare crystals</div>
              </div>
            </GlassCard>
          </motion.div>
        </div>
      </div>

      {/* Achievements Modal */}
      <AnimatePresence>
        {showAchievements && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(2, 6, 23, 0.8)',
              backdropFilter: 'blur(8px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 200,
            }}
            onClick={() => setShowAchievements(false)}
          >
            <motion.div
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              onClick={(e: React.MouseEvent) => e.stopPropagation()}
              style={{ width: '100%', maxWidth: '500px', margin: '0 20px' }}
            >
              <GlassCard
                style={{
                  padding: '2rem',
                  maxHeight: '80vh',
                  overflowY: 'auto',
                  border: '1px solid rgba(255,255,255,0.1)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '2rem' }}>
                  <Trophy size={28} color="#fbbf24" />
                  <h2 style={{ margin: 0, fontSize: '1.8rem', fontWeight: 800 }}>Achievements</h2>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  {ACHIEVEMENTS.map((achievement) => {
                    const unlocked = stats.achievements.includes(achievement.id);
                    return (
                      <div
                        key={achievement.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '1.2rem',
                          padding: '1.2rem',
                          background: unlocked ? 'rgba(99, 102, 241, 0.15)' : 'rgba(255, 255, 255, 0.03)',
                          border: `1px solid ${unlocked ? 'rgba(99, 102, 241, 0.3)' : 'rgba(255, 255, 255, 0.05)'}`,
                          borderRadius: '16px',
                          opacity: unlocked ? 1 : 0.6,
                          transition: 'all 0.3s',
                        }}
                      >
                        <span style={{ fontSize: '2.5rem', filter: unlocked ? 'drop-shadow(0 0 10px rgba(255,255,255,0.3))' : 'grayscale(1)' }}>{achievement.icon}</span>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontWeight: 700, fontSize: '1.1rem', color: unlocked ? '#e0e7ff' : '#94a3b8' }}>{achievement.name}</div>
                          <div style={{ fontSize: '0.85rem', color: '#64748b', marginTop: '4px' }}>{achievement.description}</div>
                        </div>
                        {unlocked && (
                          <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: 'rgba(74, 222, 128, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#4ade80' }}>
                            ✓
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </GlassCard>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.8; transform: scale(1.02); }
        }
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes scaleIn {
          from { transform: scale(0.5); opacity: 0; }
          to { transform: scale(1); opacity: 1; }
        }
      `}</style>
    </div>
  );
}

// Game Over
function GameOverScreen({
  gameState,
  stats,
  onRestart,
  onMenu,
  difficultySettings,
}: {
  gameState: GameState;
  stats: GameStats;
  onRestart: () => void;
  onMenu: () => void;
  difficultySettings: typeof DIFFICULTY_SETTINGS.normal;
}) {
  const currentHighScore = stats.highScores ? stats.highScores[gameState.difficulty] : stats.highScore;
  const isNewHighScore = gameState.score > currentHighScore - gameState.score;

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0, 0, 0, 0.95)',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        color: 'white',
        animation: 'fadeIn 0.5s ease',
      }}
    >
      <div 
        style={{ 
          padding: '0.4rem 0.8rem', 
          borderRadius: '8px', 
          background: difficultySettings.color + '33', 
          color: difficultySettings.color, 
          fontWeight: 800, 
          marginBottom: '1rem',
          border: `1px solid ${difficultySettings.color}88`
        }}
      >
        {difficultySettings.emoji} {difficultySettings.label} MODE
      </div>
      <h2 style={{ fontSize: '2.5rem', margin: 0 }}>
        {isNewHighScore ? '🎉 NEW HIGH SCORE!' : 'GAME OVER'}
      </h2>

      <div
        style={{
          fontSize: '6rem',
          fontWeight: 900,
          margin: '1rem 0',
          background: 'linear-gradient(135deg, #667eea, #764ba2)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
        }}
      >
        {gameState.score.toLocaleString()}
      </div>

      {/* Stats Grid */}
      <GlassCard style={{ padding: '1.5rem 2rem', marginBottom: '2rem' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '2rem', textAlign: 'center' }}>
          <div>
            <div style={{ fontSize: '0.75rem', opacity: 0.6, textTransform: 'uppercase' }}>Level Reached</div>
            <div style={{ fontSize: '2rem', fontWeight: 900 }}>{gameState.level}</div>
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', opacity: 0.6, textTransform: 'uppercase' }}>Max Combo</div>
            <div style={{ fontSize: '2rem', fontWeight: 900, color: '#ffc107' }}>{stats.maxCombo}x</div>
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', opacity: 0.6, textTransform: 'uppercase' }}>Crystals</div>
            <div style={{ fontSize: '2rem', fontWeight: 900 }}>{stats.totalCaught}</div>
          </div>
        </div>
      </GlassCard>

      {/* Buttons */}
      <div style={{ display: 'flex', gap: '1rem' }}>
        <button
          onClick={onRestart}
          style={{
            padding: '1rem 2rem',
            fontSize: '1.2rem',
            fontWeight: 700,
            border: 'none',
            borderRadius: '50px',
            background: 'linear-gradient(135deg, #667eea, #764ba2)',
            color: 'white',
            cursor: 'pointer',
          }}
        >
          🔄 Play Again
        </button>
        <button
          onClick={onMenu}
          style={{
            padding: '1rem 2rem',
            fontSize: '1.2rem',
            fontWeight: 600,
            border: '2px solid rgba(255, 255, 255, 0.2)',
            borderRadius: '50px',
            background: 'transparent',
            color: 'white',
            cursor: 'pointer',
          }}
        >
          🏠 Menu
        </button>
      </div>
    </div>
  );
}

// Webcam Preview
function WebcamPreview({ videoRef, isReady }: { videoRef: React.MutableRefObject<HTMLVideoElement | null>; isReady: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!isReady || !videoRef.current || !canvasRef.current) return;

    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;

    const draw = () => {
      if (videoRef.current) {
        ctx.save();
        ctx.scale(-1, 1);
        ctx.drawImage(videoRef.current, -160, 0, 160, 120);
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
      width={160}
      height={120}
      style={{
        position: 'absolute',
        bottom: '1.5rem',
        right: '1.5rem',
        borderRadius: '16px',
        border: '3px solid rgba(255, 255, 255, 0.15)',
        boxShadow: '0 8px 32px rgba(0, 0, 0, 0.4)',
      }}
    />
  );
}

// ============================================
// MAIN GAME COMPONENT
// ============================================
export default function CrystalCatcherGame() {
  const [screen, setScreen] = useState<'menu' | 'game' | 'gameover'>('menu');
  const [isTrackingReady, setIsTrackingReady] = useState(false);
  const [trackingError, setTrackingError] = useState<string | null>(null);
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  
  const [gameState, setGameState] = useState<GameState>({
    score: 0,
    combo: 0,
    lives: CONFIG.MAX_LIVES, // Default, will be overridden
    level: 1,
    xp: 0,
    xpToNext: CONFIG.XP_PER_LEVEL,
    isPlaying: false,
    isPaused: false,
    gameOver: false,
    powerUp: { type: null, timeLeft: 0, active: false },
    showLevelUp: false,
    newAchievement: null,
    gameStartTime: Date.now(),
    isGracePeriod: true,
    difficulty: 'normal',
    elapsedTime: 0,
  });

  const [stats, setStats] = useState<GameStats>(() => {
    const saved = localStorage.getItem('crystalStats');
    return saved
      ? JSON.parse(saved)
      : {
          totalCaught: 0,
          totalMissed: 0,
          maxCombo: 0,
          highScore: 0,
          highScores: { easy: 0, normal: 0, hard: 0, extreme: 0 },
          level: 1,
          legendariesCaught: 0,
          totalXP: 0,
          achievements: [],
        };

  });

  // Initialize hand tracking
  useEffect(() => {
    if (screen !== 'game') return;

    const manager = HandTrackingManager.getInstance();
    
    manager.initialize(
      () => {
        setIsTrackingReady(true);
        setVideo(manager.getVideo());
      },
      (error) => setTrackingError(error)
    );

    return () => {
      manager.stop();
    };

  }, [screen]);

  // Save stats
  useEffect(() => {
    localStorage.setItem('crystalStats', JSON.stringify(stats));
  }, [stats]);

  // Update high score
  useEffect(() => {
    if (gameState.score > stats.highScore) {
      setStats((prev) => ({ ...prev, highScore: gameState.score }));
    }
    
    // Update difficulty-specific high score
    const currentDiffScore = stats.highScores ? stats.highScores[gameState.difficulty] : 0;
    if (gameState.score > currentDiffScore) {
      setStats((prev) => ({
        ...prev,
        highScores: {
          ...(prev.highScores || { easy: 0, normal: 0, hard: 0, extreme: 0 }),
          [gameState.difficulty]: gameState.score,
        },
      }));
    }

    if (gameState.level > stats.level) {
      setStats((prev) => ({ ...prev, level: gameState.level }));
    }
  }, [gameState.score, gameState.level, gameState.difficulty, stats.highScore, stats.level, stats.highScores]);

  // Check achievements
  useEffect(() => {
    ACHIEVEMENTS.forEach((achievement) => {
      if (!stats.achievements.includes(achievement.id) && achievement.requirement(stats)) {
        setStats((prev) => ({
          ...prev,
          achievements: [...prev.achievements, achievement.id],
        }));
        setGameState((prev) => ({ ...prev, newAchievement: achievement.name }));
        setTimeout(() => setGameState((prev) => ({ ...prev, newAchievement: null })), 3000);
      }
    });
  }, [stats]);

  // Handle game over
  useEffect(() => {
    if (gameState.gameOver && screen === 'game') {
      HandTrackingManager.getInstance().stop();
      setTimeout(() => setScreen('gameover'), 500);
    }
  }, [gameState.gameOver, screen]);

  // Start game
  const handleStart = useCallback((difficulty: Difficulty) => {
    resetHandState();
    setIsTrackingReady(false);
    setTrackingError(null);
    setScreen('game');
    
    const settings = DIFFICULTY_SETTINGS[difficulty];
    
    setGameState({
      score: 0,
      combo: 0,
      lives: settings.lives,
      level: 1,
      xp: 0,
      xpToNext: CONFIG.XP_PER_LEVEL,
      isPlaying: true,
      isPaused: false,
      gameOver: false,
      powerUp: { type: null, timeLeft: 0, active: false },
      showLevelUp: false,
      newAchievement: null,
      gameStartTime: Date.now(),
      isGracePeriod: true,
      difficulty,
      elapsedTime: 0,
    });
  }, []);

  const handleRestart = useCallback(() => {
    resetHandState();
    HandTrackingManager.getInstance().start();
    
    setGameState((prev) => {
      const settings = DIFFICULTY_SETTINGS[prev.difficulty];
      return {
        score: 0,
        combo: 0,
        lives: settings.lives,
        level: 1,
        xp: 0,
        xpToNext: CONFIG.XP_PER_LEVEL,
        isPlaying: true,
        isPaused: false,
        gameOver: false,
        powerUp: { type: null, timeLeft: 0, active: false },
        showLevelUp: false,
        newAchievement: null,
        gameStartTime: Date.now(),
        isGracePeriod: true,
        difficulty: prev.difficulty,
        elapsedTime: 0,
      };

    });
    setScreen('game');
  }, []);

  const handleMenu = useCallback(() => {
    HandTrackingManager.getInstance().stop();
    setScreen('menu');
  }, []);

  const handleLevelUpComplete = useCallback(() => {
    setGameState((prev) => ({ ...prev, showLevelUp: false }));
  }, []);

  return (
    <div
      style={{
        width: '100%',
        height: '100vh',
        background: '#0a0a0a',
        position: 'relative',
        overflow: 'hidden',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        color: 'white',
      }}
    >
      {/* Menu */}
      {screen === 'menu' && <MainMenu onStart={handleStart} stats={stats} />}

      {/* Game Over */}
      {screen === 'gameover' && (
        <GameOverScreen 
          gameState={gameState} 
          stats={stats} 
          onRestart={handleRestart} 
          onMenu={handleMenu} 
          difficultySettings={DIFFICULTY_SETTINGS[gameState.difficulty]}
        />
      )}

      {/* Game */}
      {screen === 'game' && (
        <>
          <GameHUD gameState={gameState} stats={stats} difficultySettings={DIFFICULTY_SETTINGS[gameState.difficulty]} />
          
          <Canvas
            camera={{ position: [0, 0, 9], fov: 50 }}
            shadows
            style={{
              background: 'linear-gradient(to bottom, #1a1a2e, #0a0a0a)',
            }}
          >
            <GameScene
              gameState={gameState}
              setGameState={setGameState}
              stats={stats}
              setStats={setStats}
              level={gameState.level}
              difficultySettings={DIFFICULTY_SETTINGS[gameState.difficulty]}
            />
          </Canvas>

          {isTrackingReady && <WebcamPreview videoRef={{ current: video }} isReady={isTrackingReady} />}

          {/* Hand indicator */}
          {isTrackingReady && (
            <div
              style={{
                position: 'absolute',
                bottom: '1.5rem',
                left: '1.5rem',
                padding: '0.6rem 1.2rem',
                borderRadius: '50px',
                background: handState.detected ? 'rgba(76, 175, 80, 0.9)' : 'rgba(244, 67, 54, 0.9)',
                fontSize: '0.85rem',
                fontWeight: 600,
              }}
            >
              {handState.detected ? '✋ Tracking' : '❌ Show Hand'}
            </div>
          )}

          {/* Level up overlay */}
          {gameState.showLevelUp && (
            <LevelUpOverlay level={gameState.level} onComplete={handleLevelUpComplete} />
          )}

          {/* Achievement notification */}
          {gameState.newAchievement && (
            <GlassCard
              style={{
                position: 'absolute',
                top: '10rem',
                left: '50%',
                transform: 'translateX(-50%)',
                padding: '1rem 2rem',
                animation: 'scaleIn 0.5s ease',
                background: 'rgba(102, 126, 234, 0.3)',
                borderColor: '#667eea',
              }}
            >
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '0.8rem', opacity: 0.8 }}>🏆 Achievement Unlocked!</div>
                <div style={{ fontSize: '1.2rem', fontWeight: 700 }}>{gameState.newAchievement}</div>
              </div>
            </GlassCard>
          )}
        </>
      )}

      {/* Loading */}
      {screen === 'game' && !isTrackingReady && !trackingError && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(0, 0, 0, 0.9)',
            zIndex: 300,
          }}
        >
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '4rem', marginBottom: '1rem', animation: 'pulse 1s ease-in-out infinite' }}>🖐️</div>
            <div style={{ fontSize: '1.2rem' }}>Initializing camera...</div>
          </div>
        </div>
      )}

      {/* Error */}
      {trackingError && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(0, 0, 0, 0.95)',
            zIndex: 300,
          }}
        >
          <GlassCard style={{ padding: '2rem', textAlign: 'center', maxWidth: '400px', background: 'rgba(244, 67, 54, 0.2)' }}>
            <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>⚠️</div>
            <div style={{ marginBottom: '1rem' }}>{trackingError}</div>
            <button
              onClick={() => window.location.reload()}
              style={{
                padding: '0.8rem 1.5rem',
                background: '#f44336',
                border: 'none',
                borderRadius: '8px',
                color: 'white',
                cursor: 'pointer',
                fontWeight: 600,
              }}
            >
              Retry
            </button>
          </GlassCard>
        </div>
      )}

      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes scaleIn {
          from { transform: translateX(-50%) scale(0.5); opacity: 0; }
          to { transform: translateX(-50%) scale(1); opacity: 1; }
        }
      `}</style>
    </div>
  );
}

