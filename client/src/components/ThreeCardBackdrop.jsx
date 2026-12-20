import React, { Component, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float } from '@react-three/drei';
import * as THREE from 'three';
import { useTheme } from '../context/ThemeContext.jsx';
import './ThreeCardBackdrop.css';

/* ── Theme-driven palettes for the ambient "story weave" scene ─────────────── */
const PALETTES = {
  dark: {
    ribbons: ['#7c8cff', '#4fd1c5', '#a78bfa'],
    particles: ['#c7d2fe', '#7c8cff', '#5eead4'],
    ribbonOpacity: 0.16,
    particleOpacity: 0.55,
    ambientIntensity: 0.55,
    keyLight: '#a5b4fc',
    fillLight: '#5eead4'
  },
  light: {
    ribbons: ['#6366f1', '#94a3b8', '#c4b5fd'],
    particles: ['#818cf8', '#94a3b8', '#a5b4fc'],
    ribbonOpacity: 0.11,
    particleOpacity: 0.42,
    ambientIntensity: 0.9,
    keyLight: '#e2e8f0',
    fillLight: '#c7d2fe'
  }
};

/* ── WebGL capability check (runs once on client) ──────────────────────────── */
const supportsWebGL = () => {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl'))
    );
  } catch {
    return false;
  }
};

/* ── Error boundary so a GPU/context failure degrades cleanly to CSS ───────── */
class CanvasErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

/* ── Soft radial particle sprite texture (avoids harsh square points) ──────── */
const createGlowTexture = () => {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const half = size / 2;
    const gradient = ctx.createRadialGradient(half, half, 0, half, half, half);
    gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
    gradient.addColorStop(0.35, 'rgba(255, 255, 255, 0.55)');
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
};

/* ── Build low-poly "story weave" ribbon geometries using Catmull-Rom curves ─ */
const createRibbonConfigs = () => [
  {
    points: [
      new THREE.Vector3(-12, 2.8, -4.5),
      new THREE.Vector3(-5, 0.6, -2.5),
      new THREE.Vector3(2, 2.2, -3.5),
      new THREE.Vector3(10, -0.4, -2.0),
      new THREE.Vector3(14, 1.8, -4.0)
    ],
    radius: 0.24,
    speed: 0.14,
    phase: 0
  },
  {
    points: [
      new THREE.Vector3(-13, -1.8, -3.2),
      new THREE.Vector3(-4, -0.2, -4.8),
      new THREE.Vector3(3.5, -2.4, -2.6),
      new THREE.Vector3(9, -0.8, -3.8),
      new THREE.Vector3(14, -2.6, -5.2)
    ],
    radius: 0.18,
    speed: 0.11,
    phase: 1.8
  },
  {
    points: [
      new THREE.Vector3(-10, -3.4, -5.5),
      new THREE.Vector3(-2, 1.6, -5.8),
      new THREE.Vector3(4.5, -0.5, -4.6),
      new THREE.Vector3(11, 2.8, -5.4)
    ],
    radius: 0.14,
    speed: 0.09,
    phase: 3.4
  }
];

/* ── Translucent undulating ribbons reacting softly to pointer movement ────── */
const WeaveRibbons = ({ palette, pointerRef, reducedMotion }) => {
  const groupRef = useRef(null);
  const meshRefs = useRef([]);

  const ribbons = useMemo(() => {
    return createRibbonConfigs().map((cfg) => {
      const curve = new THREE.CatmullRomCurve3(cfg.points);
      // Low tubular/radial segments keep draw work lightweight and softly faceted
      const geometry = new THREE.TubeGeometry(curve, 52, cfg.radius, 8, false);
      return { ...cfg, geometry };
    });
  }, []);

  useEffect(() => {
    return () => {
      ribbons.forEach((ribbon) => ribbon.geometry.dispose());
    };
  }, [ribbons]);

  useFrame((state, delta) => {
    if (reducedMotion || !groupRef.current) return;
    const t = state.clock.elapsedTime;
    const lerpFactor = Math.min(1, delta * 2.2);

    // Subtle parallax tilt driven by shared pointer ref (zero React re-renders)
    const targetRotY = pointerRef.current.x * 0.14;
    const targetRotX = -pointerRef.current.y * 0.08;
    groupRef.current.rotation.y = THREE.MathUtils.lerp(
      groupRef.current.rotation.y,
      targetRotY,
      lerpFactor
    );
    groupRef.current.rotation.x = THREE.MathUtils.lerp(
      groupRef.current.rotation.x,
      targetRotX,
      lerpFactor
    );

    // Gentle individual breathing motion per ribbon
    meshRefs.current.forEach((mesh, idx) => {
      if (!mesh) return;
      const cfg = ribbons[idx];
      mesh.position.y = Math.sin(t * cfg.speed + cfg.phase) * 0.28;
      mesh.rotation.z = Math.cos(t * cfg.speed * 0.8 + cfg.phase) * 0.03;
    });
  });

  const ribbonContent = (
    <group ref={groupRef}>
      {ribbons.map((ribbon, idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            meshRefs.current[idx] = el;
          }}
          geometry={ribbon.geometry}
        >
          <meshStandardMaterial
            color={palette.ribbons[idx % palette.ribbons.length]}
            transparent
            opacity={palette.ribbonOpacity}
            roughness={0.35}
            metalness={0.25}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  );

  // Use drei's Float for organic multi-axis drift when motion is allowed
  return reducedMotion ? (
    ribbonContent
  ) : (
    <Float speed={0.9} rotationIntensity={0.08} floatIntensity={0.35}>
      {ribbonContent}
    </Float>
  );
};

/* ── Single draw-call glowing dust / ember particle field ──────────────────── */
const FloatingEmbers = ({ palette, pointerRef, reducedMotion, count = 72 }) => {
  const pointsRef = useRef(null);
  const glowTexture = useMemo(() => createGlowTexture(), []);

  // Generate deterministic-feel initial particle attributes once
  const { positions, basePositions, phases, speeds } = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const base = new Float32Array(count * 3);
    const ph = new Float32Array(count);
    const sp = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const x = (Math.random() - 0.5) * 22;
      const y = (Math.random() - 0.5) * 13;
      const z = -1.5 - Math.random() * 5.5;
      pos[i3] = base[i3] = x;
      pos[i3 + 1] = base[i3 + 1] = y;
      pos[i3 + 2] = base[i3 + 2] = z;
      ph[i] = Math.random() * Math.PI * 2;
      sp[i] = 0.2 + Math.random() * 0.45;
    }

    return { positions: pos, basePositions: base, phases: ph, speeds: sp };
  }, [count]);

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geo;
  }, [positions]);

  // Color array reacts cleanly to theme changes via a separate attribute update
  const colorArray = useMemo(() => new Float32Array(count * 3), [count]);

  useEffect(() => {
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const hex = palette.particles[i % palette.particles.length];
      c.set(hex);
      colorArray[i * 3] = c.r;
      colorArray[i * 3 + 1] = c.g;
      colorArray[i * 3 + 2] = c.b;
    }
    const existing = geometry.getAttribute('color');
    if (existing) {
      existing.needsUpdate = true;
    } else {
      geometry.setAttribute('color', new THREE.BufferAttribute(colorArray, 3));
    }
  }, [geometry, colorArray, palette, count]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      glowTexture.dispose();
    };
  }, [geometry, glowTexture]);

  useFrame((state, delta) => {
    if (reducedMotion || !pointsRef.current) return;
    const t = state.clock.elapsedTime;
    const attr = geometry.getAttribute('position');
    const arr = attr.array;

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const phase = phases[i];
      const speed = speeds[i];
      arr[i3] = basePositions[i3] + Math.sin(t * speed * 0.45 + phase) * 0.35;
      // Slow upward drift wrapping softly within vertical bounds
      const driftedY = basePositions[i3 + 1] + ((t * speed * 0.22 + phase) % 13) - 6.5;
      arr[i3 + 1] = driftedY > 6.5 ? driftedY - 13 : driftedY < -6.5 ? driftedY + 13 : driftedY;
    }
    attr.needsUpdate = true;

    // Gentle parallax offset from pointer
    const lerpFactor = Math.min(1, delta * 1.8);
    pointsRef.current.position.x = THREE.MathUtils.lerp(
      pointsRef.current.position.x,
      pointerRef.current.x * 0.65,
      lerpFactor
    );
    pointsRef.current.position.y = THREE.MathUtils.lerp(
      pointsRef.current.position.y,
      pointerRef.current.y * 0.4,
      lerpFactor
    );
  });

  return (
    <points ref={pointsRef} geometry={geometry}>
      <pointsMaterial
        size={0.22}
        map={glowTexture}
        vertexColors
        transparent
        opacity={palette.particleOpacity}
        depthWrite={false}
        sizeAttenuation
      />
    </points>
  );
};

/* ── Root scene wrapper ────────────────────────────────────────────────────── */
const BackdropScene = ({ theme, pointerRef, reducedMotion }) => {
  const palette = theme === 'light' ? PALETTES.light : PALETTES.dark;

  return (
    <>
      <ambientLight intensity={palette.ambientIntensity} />
      <directionalLight position={[6, 6, 4]} intensity={0.8} color={palette.keyLight} />
      <directionalLight position={[-6, -4, 2]} intensity={0.5} color={palette.fillLight} />
      <WeaveRibbons
        palette={palette}
        pointerRef={pointerRef}
        reducedMotion={reducedMotion}
      />
      <FloatingEmbers
        palette={palette}
        pointerRef={pointerRef}
        reducedMotion={reducedMotion}
      />
    </>
  );
};

/* ── Exported Backdrop Component ───────────────────────────────────────────── */
const ThreeCardBackdrop = () => {
  const { theme } = useTheme();
  const pointerRef = useRef({ x: 0, y: 0 });
  const [webglReady, setWebglReady] = useState(() => supportsWebGL());
  const [reducedMotion, setReducedMotion] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  // Track user's reduced-motion preference dynamically
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = (e) => setReducedMotion(e.matches);
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  // Track normalized mouse coordinates in a ref so movement triggers zero re-renders
  useEffect(() => {
    if (reducedMotion || typeof window === 'undefined') return;
    const handlePointerMove = (e) => {
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = -(e.clientY / window.innerHeight) * 2 + 1;
      pointerRef.current.x = nx;
      pointerRef.current.y = ny;
    };
    window.addEventListener('mousemove', handlePointerMove, { passive: true });
    return () => window.removeEventListener('mousemove', handlePointerMove);
  }, [reducedMotion]);

  const fallbackLayer = (
    <div
      className="three-card-backdrop three-card-backdrop--fallback"
      aria-hidden="true"
    />
  );

  if (!webglReady) {
    return fallbackLayer;
  }

  return (
    <CanvasErrorBoundary fallback={fallbackLayer}>
      <div
        className="three-card-backdrop three-card-backdrop--fallback"
        aria-hidden="true"
      >
        <Canvas
          dpr={[1, 1.5]}
          frameloop={reducedMotion ? 'demand' : 'always'}
          camera={{ position: [0, 0, 7.5], fov: 48, near: 0.1, far: 30 }}
          gl={{
            alpha: true,
            antialias: true,
            powerPreference: 'low-power'
          }}
          style={{ pointerEvents: 'none' }}
          onCreated={({ gl }) => {
            const handleLost = (event) => {
              event.preventDefault();
              setWebglReady(false);
            };
            gl.domElement.addEventListener('webglcontextlost', handleLost, false);
          }}
        >
          <BackdropScene
            theme={theme}
            pointerRef={pointerRef}
            reducedMotion={reducedMotion}
          />
        </Canvas>
        <div className="three-card-backdrop__vignette" />
      </div>
    </CanvasErrorBoundary>
  );
};

export default ThreeCardBackdrop;
