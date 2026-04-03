# Crystal Catcher - High Level Project Documentation

## 1. Executive Overview
**Crystal Catcher** is an innovative, browser-based 3D arcade game that utilizes real-time artificial intelligence to provide a physics-based, hand-tracked gaming experience. 

Players use their webcam and physical hand movements to control a 3D Glass Cube on screen. The goal is to catch various falling crystals to rack up points, unlock achievements, and level up, while avoiding missing crystals which deplete the player's lives. The project bridges the gap between modern WebGL graphics and accessible computer vision running locally in the browser.

**Live Demo:** [Crystal Catcher on Vercel](https://crystal-catcher.vercel.app/)

---

## 2. Technical Stack
The application is built entirely as a Single Page Application (SPA) using a modern, fast toolchain.
* **Framework:** React 18, Vite, TypeScript
* **3D Rendering:** `three` (Three.js), `@react-three/fiber` (React wrapper for Three.js), and `@react-three/drei` (Useful helpers and abstractions for R3F).
* **Computer Vision / AI:** `@mediapipe/tasks-vision` (Google's MediaPipe model for real-time, in-browser hand landmark tracking).
* **Animations:** `framer-motion` (for high-performance UI layout animations and view transitions).
* **Icons & UI:** `lucide-react` (SVG icons).
* **Styling:** Custom CSS with structured UI components.

---

## 3. Architecture & Core Systems

### 3.1. The AI Hand Tracking Singleton (`HandTrackingManager`)
At the core of the player's input is the `HandTrackingManager`. It operates as a strict Singleton to ensure only one instance of the camera stream and AI model runs at any time, preventing memory leaks and device locks.
* **Initialization:** Requests webcam access and loads the MediaPipe Vision WebAssembly model asynchronously.
* **Detection Loop:** Uses `requestAnimationFrame` to continuously analyze the video feed. It identifies the player's palm coordinates (Landmark 9) and normalized them between `-1` and `1`.
* **Physics Translation:** The normalized 2D coordinates are fed into a Spring Physics calculation (`updateSpring()`). Because AI tracking can be jittery, the spring physics apply stiffness and damping to calculate a smooth, floating "target" vector for the 3D cube.

### 3.2. 3D World & Rendering (`CrystalCatcherGame.tsx` & `GlassCubeScene.tsx`)
The React component tree splits between the standard HTML/DOM UI overlay (built with Framer Motion) and the WebGL Canvas environment.
* **The Canvas:** Renders the 3D world at 60+ FPS.
* **PlayerCube:** A 3D box (using Drei's `RoundedBox` and `MeshTransmissionMaterial` for a glass-like look) that binds its position to the smoothed `handState` coordinates.
* **Crystals & Power-Ups:** Spawning entities that are updated every frame within a `useFrame` hook. They have unique velocities, rotations, gravity impacts, and bounding-box collision logic connecting them to the PlayerCube.
* **Particle & Effect System:** Floating text (`PopScoreEffect`) and particle burst (`ParticleExplosion`) components that are instantiated into state arrays when collisions happen, managing their own lifecycle and opacity/size decay frame-by-frame.

### 3.3. Audio System (`AudioSystem`)
The game generates procedural sound effects using the Web Audio API (`AudioContext`), avoiding the need to load heavy `.mp3` or `.wav` files. It creates sine, square, sawtooth, and triangle wave oscillators depending on the action (e.g., higher pitch/frequency for rarer crystals, escalating pitches for combos).

---

## 4. Game Mechanics

### 4.1. The Crystal System
Crystals are the primary objective. They spawn continuously based on the current interval. They possess specific properties:
* **Tiers & Rarity:** Quartz (Common), Sapphire (Common), Emerald (Uncommon), Ruby (Rare), Amethyst (Epic), Diamond (Legendary), Prismatic (Mythic).
* **Dynamic Traits:** Higher rarity crystals move differently (e.g., zigzag or spiraling patterns at higher levels), emit stronger graphical glows, have unique sound effects, and offer exponentially higher points.

### 4.2. Power-Ups
Special items occasionally drop with powerful, temporary impacts on the game loop:
* **Magnet:** Magnetically pulls nearby crystals toward the player's cube, ignoring strict X/Y alignment.
* **Slow-Mo:** Heavily dampens gravity and velocity for all falling entities, making it easy to clear the screen.
* **2x Points:** Doubles all point acquisitions.
* **Shield:** Prevents the player from losing a life upon missing a crystal.
* **Extra Life:** Restores a lost life up to the maximum cap.

### 4.3. Progression, Difficulty, and State
The `GameState` interface acts as the central brain of the run.
* **Leveling:** Catching crystals yields XP. At configurable XP thresholds, the player levels up.
* **Difficulty Scaling:** As the player levels up, properties like base fall speed, spawn intervals, and power-up durations smoothly interpolate, forcing the player to move faster.
* **Combo System:** Sequential catches increment a multiplier. Dropping a crystal resets the multiplier to 1x and removes a life.
* **Global Difficulties:** Players can explicitly choose Easy, Normal, Hard, or Extreme modes before a run, which dictate the starting baseline conditions (number of starting lives, cube size, default speed).

### 4.4. Achievements
Players unlock localized badges (Achievements) during runs for hitting milestones (e.g., 10x Combo, Catching a Legendary, Reaching 5,000 Points). These trigger UI popups and are tracked persistently.

---

## 5. Potential Future Expansion Roadmap
This highly scalable codebase supports numerous future features:
1. **Enhanced Visual Post-Processing:** Implementing `@react-three/postprocessing` (Bloom, Depth of Field, Chromatic Aberration) to dramatically increase graphical fidelity and make the emissive crystals "pop."
2. **Hazard Entities:** Introducing red "Bombs" or "Anti-Crystals" that the player must physically dodge with their hand, introducing negative state effects (screen shake, point loss) if collided with.
3. **Database & Global Leaderboards:** Tying the local `highScores` state to a backend like Firebase or Supabase for a competitive ecosystem.
4. **Touch & Mouse Fallback Controls:** Building an interactive joystick overlay or drag-to-move mechanics so users without webcams (e.g., Mobile safari users) can play seamlessly.
5. **Cosmetic Unlocks:** Using a global currency tracked in `localStorage` to purchase customized sizes, shapes, and inner materials for the Glass Cube.
