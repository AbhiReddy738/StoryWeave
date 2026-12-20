import React, { Component, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float } from '@react-three/drei';
import * as THREE from 'three';
import { useTheme } from '../context/ThemeContext.jsx';
import './AboutHeroScene.css';

/* ── Neutral frosted-slate palettes with one restrained sky/teal accent ────── */
const HERO_PALETTES = {
  dark: {
    knot: '#cbd5e1',
    knotEmissive: '#1e293b',
    wire: '#e2e8f0',
    ringPrimary: '#38bdf8',
    ringSecondary: '#64748b',
    nodes: ['#f1f5f9', '#38bdf8', '#94a3b8'],
    particles: ['#cbd5e1', '#94a3b8', '#38bdf8'],
    ambient: 0.75,
    keyLight: '#f8fafc',
    rimLight: '#38bdf8',
    knotOpacity: 0.9,
    ringOpacity: 0.34,
    wireOpacity: 0.1
  },
  light: {
    knot: '#64748b',
    knotEmissive: '#cbd5e1',
    wire: '#334155',
    ringPrimary: '#0ea5e9',
    ringSecondary: '#94a3b8',
    nodes: ['#334155', '#0ea5e9', '#64748b'],
    particles: ['#64748b', '#94a3b8', '#0ea5e9'],
    ambient: 1.0,
    keyLight: '#ffffff',
    rimLight: '#bae6fd',
    knotOpacity: 0.85,
    ringOpacity: 0.36,
    wireOpacity: 0.1
  }
};

/* ── WebGL capability check ────────────────────────────────────────────────── */
const hasWebGLSupport = () => {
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

/* ── Error boundary so GPU/context issues degrade cleanly to CSS ───────────── */
class HeroErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

/* ── Soft circular sprite for subtle dust points ───────────────────────────── */
const createSoftDotTexture = () => {
  const size = 48;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.35)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
};

/* ── Calm, neutral metallic/frosted woven geometry ─────────────────────────── */
const CalmWovenForm = ({ palette, pointerRef, reducedMotion, isCompact }) => {
  const rootRef = useRef(null);
  const knotRef = useRef(null);
  const ringARef = useRef(null);
  const ringBRef = useRef(null);
  const orbitRef = useRef(null);

  const scale = isCompact ? 0.82 : 1;
  const particleCount = isCompact ? 22 : 34;

  const dotTexture = useMemo(() => createSoftDotTexture(), []);

  const knotGeometry = useMemo(
    () => new THREE.TorusKnotGeometry(1.0, 0.2, isCompact ? 68 : 96, 16, 2, 3),
    [isCompact]
  );
  const ringAGeometry = useMemo(
    () => new THREE.TorusGeometry(1.88, 0.024, 12, isCompact ? 64 : 88),
    [isCompact]
  );
  const ringBGeometry = useMemo(
    () => new THREE.TorusGeometry(2.18, 0.018, 12, isCompact ? 64 : 88),
    [isCompact]
  );
  const nodeGeo = useMemo(() => new THREE.SphereGeometry(0.075, 16, 16), []);

  const orbitNodes = useMemo(() => {
    return Array.from({ length: 5 }, (_, idx) => {
      const angle = (idx / 5) * Math.PI * 2;
      const radius = idx % 2 === 0 ? 1.88 : 2.18;
      return {
        position: [Math.cos(angle) * radius, Math.sin(angle) * 0.48, Math.sin(angle) * radius * 0.48],
        colorIndex: idx
      };
    });
  }, []);

  const particleGeo = useMemo(() => {
    const pos = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = 2.0 + Math.random() * 1.15;
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi) * 0.72;
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return geo;
  }, [particleCount]);

  const particleColors = useMemo(() => new Float32Array(particleCount * 3), [particleCount]);

  useEffect(() => {
    const c = new THREE.Color();
    for (let i = 0; i < particleCount; i++) {
      c.set(palette.particles[i % palette.particles.length]);
      particleColors[i * 3] = c.r;
      particleColors[i * 3 + 1] = c.g;
      particleColors[i * 3 + 2] = c.b;
    }
    const existing = particleGeo.getAttribute('color');
    if (existing) {
      existing.needsUpdate = true;
    } else {
      particleGeo.setAttribute('color', new THREE.BufferAttribute(particleColors, 3));
    }
  }, [particleGeo, particleColors, palette, particleCount]);

  useEffect(() => {
    return () => {
      knotGeometry.dispose();
      ringAGeometry.dispose();
      ringBGeometry.dispose();
      nodeGeo.dispose();
      particleGeo.dispose();
      dotTexture.dispose();
    };
  }, [knotGeometry, ringAGeometry, ringBGeometry, nodeGeo, particleGeo, dotTexture]);

  useFrame((state, delta) => {
    if (reducedMotion || !rootRef.current) return;
    const t = state.clock.elapsedTime;
    const lerp = Math.min(1, delta * 2.4);

    // Subtle pointer parallax using refs (zero React re-renders)
    rootRef.current.rotation.y = THREE.MathUtils.lerp(
      rootRef.current.rotation.y,
      pointerRef.current.x * 0.25 + t * 0.1,
      lerp
    );
    rootRef.current.rotation.x = THREE.MathUtils.lerp(
      rootRef.current.rotation.x,
      -pointerRef.current.y * 0.14,
      lerp
    );

    if (knotRef.current) knotRef.current.rotation.z = t * 0.12;
    if (ringARef.current) ringARef.current.rotation.z = -t * 0.14;
    if (ringBRef.current) ringBRef.current.rotation.y = t * 0.11;
    if (orbitRef.current) orbitRef.current.rotation.y = t * 0.18;
  });

  const content = (
    <group ref={rootRef} scale={scale}>
      <group ref={knotRef}>
        <mesh geometry={knotGeometry}>
          <meshStandardMaterial
            color={palette.knot}
            emissive={palette.knotEmissive}
            emissiveIntensity={0.18}
            transparent
            opacity={palette.knotOpacity}
            roughness={0.32}
            metalness={0.55}
          />
        </mesh>
        <mesh geometry={knotGeometry} scale={1.025}>
          <meshBasicMaterial
            color={palette.wire}
            wireframe
            transparent
            opacity={palette.wireOpacity}
          />
        </mesh>
      </group>

      {/* Subtle accent orbital ring */}
      <mesh
        ref={ringARef}
        geometry={ringAGeometry}
        rotation={[Math.PI * 0.34, Math.PI * 0.16, 0]}
      >
        <meshStandardMaterial
          color={palette.ringPrimary}
          transparent
          opacity={palette.ringOpacity}
          roughness={0.3}
          metalness={0.45}
        />
      </mesh>

      {/* Muted slate secondary ring */}
      <mesh
        ref={ringBRef}
        geometry={ringBGeometry}
        rotation={[-Math.PI * 0.28, -Math.PI * 0.2, 0.25]}
      >
        <meshStandardMaterial
          color={palette.ringSecondary}
          transparent
          opacity={palette.ringOpacity * 0.8}
          roughness={0.4}
          metalness={0.4}
        />
      </mesh>

      <group ref={orbitRef}>
        {orbitNodes.map((node, idx) => (
          <mesh key={idx} position={node.position} geometry={nodeGeo}>
            <meshStandardMaterial
              color={palette.nodes[node.colorIndex % palette.nodes.length]}
              roughness={0.25}
              metalness={0.35}
            />
          </mesh>
        ))}
      </group>

      <points geometry={particleGeo}>
        <pointsMaterial
          size={0.14}
          map={dotTexture}
          vertexColors
          transparent
          opacity={0.42}
          depthWrite={false}
          sizeAttenuation
        />
      </points>
    </group>
  );

  return reducedMotion ? (
    content
  ) : (
    <Float speed={0.75} rotationIntensity={0.08} floatIntensity={0.24}>
      {content}
    </Float>
  );
};

/* ── Exported About Hero 3D Scene ──────────────────────────────────────────── */
const AboutHeroScene = () => {
  const { theme } = useTheme();
  const pointerRef = useRef({ x: 0, y: 0 });
  const containerRef = useRef(null);
  const [webglReady, setWebglReady] = useState(() => hasWebGLSupport());
  const [isCompact, setIsCompact] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 640 : false
  );
  const [reducedMotion, setReducedMotion] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setIsCompact(window.innerWidth <= 640);
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (reducedMotion || typeof window === 'undefined') return;
    const onMove = (e) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      pointerRef.current.x = Math.max(-1, Math.min(1, nx));
      pointerRef.current.y = Math.max(-1, Math.min(1, ny));
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => window.removeEventListener('mousemove', onMove);
  }, [reducedMotion]);

  const palette = theme === 'light' ? HERO_PALETTES.light : HERO_PALETTES.dark;

  const fallbackUI = (
    <div className="about-hero-scene" aria-hidden="true">
      <div className="about-hero-fallback">
        <div className="fallback-ring fallback-ring--outer" />
        <div className="fallback-ring fallback-ring--mid" />
        <div className="fallback-ring fallback-ring--inner" />
        <div className="fallback-core" />
      </div>
    </div>
  );

  if (!webglReady) return fallbackUI;

  return (
    <HeroErrorBoundary fallback={fallbackUI}>
      <div ref={containerRef} className="about-hero-scene" aria-hidden="true">
        <Canvas
          dpr={[1, 1.5]}
          frameloop={reducedMotion ? 'demand' : 'always'}
          camera={{ position: [0, 0, 5.8], fov: 44, near: 0.1, far: 30 }}
          gl={{ alpha: true, antialias: true, powerPreference: 'low-power' }}
          style={{ pointerEvents: 'none' }}
          onCreated={({ gl }) => {
            const onLost = (event) => {
              event.preventDefault();
              setWebglReady(false);
            };
            gl.domElement.addEventListener('webglcontextlost', onLost, false);
          }}
        >
          <ambientLight intensity={palette.ambient} />
          <directionalLight position={[5, 6, 5]} intensity={1.15} color={palette.keyLight} />
          <pointLight position={[-4, -2, 3]} intensity={0.65} color={palette.rimLight} />
          <CalmWovenForm
            palette={palette}
            pointerRef={pointerRef}
            reducedMotion={reducedMotion}
            isCompact={isCompact}
          />
        </Canvas>
      </div>
    </HeroErrorBoundary>
  );
};

export default AboutHeroScene;
