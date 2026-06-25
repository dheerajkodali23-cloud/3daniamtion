"use client";

import { useRef, useMemo, useEffect, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  OrbitControls,
  Environment,
  Float,
  MeshDistortMaterial,
  Stars,
  useTexture,
} from "@react-three/drei";
import * as THREE from "three";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

/* ------------------------------------------------------------------ */
/*  SCULPTURE GEOMETRY — procedural bust matching the reference image  */
/* ------------------------------------------------------------------ */

function createSculptureGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const addVertex = (x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number) => {
    positions.push(x, y, z);
    normals.push(nx, ny, nz);
    uvs.push(u, v);
    return (positions.length / 3) - 1;
  };

  const addTri = (a: number, b: number, c: number) => {
    indices.push(a, b, c);
  };

  const addQuad = (a: number, b: number, c: number, d: number) => {
    indices.push(a, b, c, a, c, d);
  };

  const resU = 64;
  const resV = 48;

  // Sculptural bust parametric surface
  const sculptSurface = (u: number, v: number): [number, number, number, number, number, number] => {
    const angle = u * Math.PI * 2;
    const t = v; // 0 = bottom, 1 = top

    // Base radius profile - sculptural bust shape
    let radius: number;
    if (t < 0.12) {
      // Base/pedestal area
      radius = 0.55 + t * 2.0;
    } else if (t < 0.25) {
      // Neck transition
      const nt = (t - 0.12) / 0.13;
      radius = 0.79 + nt * 0.15;
    } else if (t < 0.35) {
      // Lower face / jaw
      const jt = (t - 0.25) / 0.10;
      radius = 0.94 + jt * 0.12;
    } else if (t < 0.55) {
      // Mid face - widest at cheeks
      const mt = (t - 0.35) / 0.20;
      radius = 1.06 - mt * 0.06;
    } else if (t < 0.72) {
      // Upper face / forehead
      const ut = (t - 0.55) / 0.17;
      radius = 1.0 - ut * 0.18;
    } else if (t < 0.88) {
      // Hair volume - larger radius
      const ht = (t - 0.72) / 0.16;
      radius = 0.82 + ht * 0.25;
    } else {
      // Top of head / hair
      const tt = (t - 0.88) / 0.12;
      radius = 1.07 * (1 - tt * 0.6);
    }

    // Sculptural modifications for realistic bust
    // Face front direction (slight turn to the right)
    const turnAngle = 0.25;
    const faceFront = Math.cos(turnAngle);
    const faceSide = Math.sin(turnAngle);

    // Modify radius based on angle for face shape
    let r = radius;
    const faceAngle = Math.atan2(Math.sin(angle), Math.cos(angle));
    const normalizedAngle = ((faceAngle + Math.PI) % (Math.PI * 2));

    // Front of face is narrower, sides are rounder
    const frontFactor = Math.max(0, Math.cos(normalizedAngle - turnAngle));
    r = r * (0.92 + frontFactor * 0.16);

    // Chin projection
    if (t > 0.22 && t < 0.32) {
      const chinDepth = Math.max(0, Math.cos(normalizedAngle - turnAngle));
      r += chinDepth * 0.08 * Math.sin((t - 0.22) / 0.10 * Math.PI);
    }

    // Nose bridge
    if (t > 0.42 && t < 0.58) {
      const noseFactor = Math.max(0, Math.cos(normalizedAngle - turnAngle));
      r += noseFactor * 0.06 * Math.sin((t - 0.42) / 0.16 * Math.PI);
    }

    // Hair volume - curly hair bumps
    if (t > 0.68) {
      const hairFactor = 1.0 - Math.abs(Math.sin((normalizedAngle - turnAngle) * 2));
      r += hairFactor * 0.08 * (1 + Math.sin(t * 40) * 0.3);
    }

    // Shoulders / draped fabric at bottom
    let y = (t - 0.5) * 2.8;
    if (t < 0.15) {
      y = (t - 0.15) * 1.5 - 0.3;
      // Wider shoulders
      const shoulderWidening = Math.abs(Math.sin(angle * 2)) * 0.15 * (0.15 - t) / 0.15;
      r += shoulderWidening;
    }

    const x = r * Math.cos(angle) * faceFront + r * Math.sin(angle) * faceSide;
    const z = -r * Math.cos(angle) * faceSide + r * Math.sin(angle) * faceFront;

    // Normal estimation
    const eps = 0.001;
    const [x1, y1, z1] = sculptSurfaceRaw(u + eps, v);
    const [x2, y2, z2] = sculptSurfaceRaw(u, v + eps);
    const dx = new THREE.Vector3(x1 - x, y1 - y, z1 - z).normalize();
    const dy = new THREE.Vector3(x2 - x, y2 - y, z2 - z).normalize();
    const n = new THREE.Vector3().crossVectors(dx, dy).normalize();

    return [x, y, z, n.x, n.y, n.z];
  };

  function sculptSurfaceRaw(u: number, v: number): [number, number, number] {
    const angle = u * Math.PI * 2;
    const t = v;
    let radius: number;
    if (t < 0.12) radius = 0.55 + t * 2.0;
    else if (t < 0.25) { const nt = (t - 0.12) / 0.13; radius = 0.79 + nt * 0.15; }
    else if (t < 0.35) { const jt = (t - 0.25) / 0.10; radius = 0.94 + jt * 0.12; }
    else if (t < 0.55) { const mt = (t - 0.35) / 0.20; radius = 1.06 - mt * 0.06; }
    else if (t < 0.72) { const ut = (t - 0.55) / 0.17; radius = 1.0 - ut * 0.18; }
    else if (t < 0.88) { const ht = (t - 0.72) / 0.16; radius = 0.82 + ht * 0.25; }
    else { const tt = (t - 0.88) / 0.12; radius = 1.07 * (1 - tt * 0.6); }

    const turnAngle = 0.25;
    const faceFront = Math.cos(turnAngle);
    const faceSide = Math.sin(turnAngle);
    const faceAngle = Math.atan2(Math.sin(angle), Math.cos(angle));
    const normalizedAngle = ((faceAngle + Math.PI) % (Math.PI * 2));
    let r = radius * (0.92 + Math.max(0, Math.cos(normalizedAngle - turnAngle)) * 0.16);

    if (t > 0.22 && t < 0.32) {
      const chinDepth = Math.max(0, Math.cos(normalizedAngle - turnAngle));
      r += chinDepth * 0.08 * Math.sin((t - 0.22) / 0.10 * Math.PI);
    }
    if (t > 0.42 && t < 0.58) {
      const noseFactor = Math.max(0, Math.cos(normalizedAngle - turnAngle));
      r += noseFactor * 0.06 * Math.sin((t - 0.42) / 0.16 * Math.PI);
    }
    if (t > 0.68) {
      const hairFactor = 1.0 - Math.abs(Math.sin((normalizedAngle - turnAngle) * 2));
      r += hairFactor * 0.08 * (1 + Math.sin(t * 40) * 0.3);
    }

    let y = (t - 0.5) * 2.8;
    if (t < 0.15) {
      y = (t - 0.15) * 1.5 - 0.3;
      r += Math.abs(Math.sin(angle * 2)) * 0.15 * (0.15 - t) / 0.15;
    }

    const x = r * Math.cos(angle) * faceFront + r * Math.sin(angle) * faceSide;
    const z = -r * Math.cos(angle) * faceSide + r * Math.sin(angle) * faceFront;
    return [x, y, z];
  }

  // Generate vertices
  const vertices: number[][] = [];
  for (let iv = 0; iv <= resV; iv++) {
    const v = iv / resV;
    const row: number[] = [];
    for (let iu = 0; iu <= resU; iu++) {
      const u = iu / resU;
      const [x, y, z, nx, ny, nz] = sculptSurface(u, v);
      const idx = addVertex(x, y, z, nx, ny, nz, u, v);
      row.push(idx);
    }
    vertices.push(row);
  }

  // Generate faces
  for (let iv = 0; iv < resV; iv++) {
    for (let iu = 0; iu < resU; iu++) {
      const a = vertices[iv][iu];
      const b = vertices[iv][iu + 1];
      const c = vertices[iv + 1][iu + 1];
      const d = vertices[iv + 1][iu];
      addQuad(a, b, c, d);
    }
  }

  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  return geo;
}

/* ------------------------------------------------------------------ */
/*  FRACTURE PIECES                                                    */
/* ------------------------------------------------------------------ */

interface FracturePiece {
  id: number;
  center: THREE.Vector3;
  vertices: number[];
  normals: number[];
  uvs: number[];
  indices: number[];
  originalPositions: Float32Array;
  crackThreshold: number;
  breakThreshold: number;
  floatSpeed: number;
  floatDirection: THREE.Vector3;
  rotationAxis: THREE.Vector3;
  rotationSpeed: number;
}

function generateFracturePieces(geometry: THREE.BufferGeometry, numPieces: number = 80): FracturePiece[] {
  const posAttr = geometry.getAttribute("position") as THREE.BufferAttribute;
  const normAttr = geometry.getAttribute("normal") as THREE.BufferAttribute;
  const uvAttr = geometry.getAttribute("uv") as THREE.BufferAttribute;
  const indexAttr = geometry.getIndex()!;

  const vertices: THREE.Vector3[] = [];
  for (let i = 0; i < posAttr.count; i++) {
    vertices.push(new THREE.Vector3(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)));
  }

  // Voronoi-like cell centers
  const centers: THREE.Vector3[] = [];
  const bounds = new THREE.Box3().setFromArray(posAttr.array as Float32Array);
  const size = new THREE.Vector3();
  bounds.getSize(size);

  for (let i = 0; i < numPieces; i++) {
    const center = new THREE.Vector3(
      bounds.min.x + Math.random() * size.x,
      bounds.min.y + Math.random() * size.y,
      bounds.min.z + Math.random() * size.z
    );
    centers.push(center);
  }

  // Assign each vertex to nearest center
  const vertexToPiece: number[] = new Array(vertices.length).fill(-1);
  for (let i = 0; i < vertices.length; i++) {
    let minDist = Infinity;
    let closest = 0;
    for (let j = 0; j < centers.length; j++) {
      const dist = vertices[i].distanceToSquared(centers[j]);
      if (dist < minDist) {
        minDist = dist;
        closest = j;
      }
    }
    vertexToPiece[i] = closest;
  }

  const pieces: FracturePiece[] = [];

  for (let p = 0; p < numPieces; p++) {
    const pieceVerts: number[] = [];
    const pieceNorms: number[] = [];
    const pieceUvs: number[] = [];
    const pieceIndices: number[] = [];
    const oldToNew: Map<number, number> = new Map();

    // Collect vertices for this piece
    for (let i = 0; i < vertices.length; i++) {
      if (vertexToPiece[i] === p) {
        const newIdx = pieceVerts.length / 3;
        oldToNew.set(i, newIdx);
        pieceVerts.push(vertices[i].x, vertices[i].y, vertices[i].z);
        pieceNorms.push(normAttr.getX(i), normAttr.getY(i), normAttr.getZ(i));
        pieceUvs.push(uvAttr.getX(i), uvAttr.getY(i));
      }
    }

    if (pieceVerts.length < 9) continue;

    // Build indices from original faces that belong to this piece
    for (let i = 0; i < indexAttr.count; i += 3) {
      const a = indexAttr.getX(i);
      const b = indexAttr.getX(i + 1);
      const c = indexAttr.getX(i + 2);

      if (vertexToPiece[a] === p && vertexToPiece[b] === p && vertexToPiece[c] === p) {
        const na = oldToNew.get(a);
        const nb = oldToNew.get(b);
        const nc = oldToNew.get(c);
        if (na !== undefined && nb !== undefined && nc !== undefined) {
          pieceIndices.push(na, nb, nc);
        }
      }
    }

    if (pieceIndices.length < 3) continue;

    // Calculate piece center
    const center = new THREE.Vector3();
    for (let i = 0; i < pieceVerts.length; i += 3) {
      center.x += pieceVerts[i];
      center.y += pieceVerts[i + 1];
      center.z += pieceVerts[i + 2];
    }
    center.divideScalar(pieceVerts.length / 3);

    // Determine thresholds based on position (cracks start from forehead/top)
    const yNorm = (center.y - bounds.min.y) / size.y;
    const crackThreshold = Math.max(0.1, 0.5 - yNorm * 0.4 + Math.random() * 0.1);
    const breakThreshold = Math.max(0.3, 0.7 - yNorm * 0.3 + Math.random() * 0.15);

    pieces.push({
      id: p,
      center,
      vertices: pieceVerts,
      normals: pieceNorms,
      uvs: pieceUvs,
      indices: pieceIndices,
      originalPositions: new Float32Array(pieceVerts),
      crackThreshold,
      breakThreshold,
      floatSpeed: 0.2 + Math.random() * 0.5,
      floatDirection: new THREE.Vector3(
        (Math.random() - 0.5) * 2,
        (Math.random() - 0.5) * 2,
        (Math.random() - 0.5) * 2
      ).normalize(),
      rotationAxis: new THREE.Vector3(
        Math.random() - 0.5,
        Math.random() - 0.5,
        Math.random() - 0.5
      ).normalize(),
      rotationSpeed: (Math.random() - 0.5) * 2,
    });
  }

  return pieces;
}

/* ------------------------------------------------------------------ */
/*  MARBLE MATERIAL                                                    */
/* ------------------------------------------------------------------ */

function MarbleMaterial({ crackProgress = 0 }: { crackProgress?: number }) {
  const materialRef = useRef<THREE.MeshStandardMaterial>(null);

  useFrame((state) => {
    if (materialRef.current) {
      materialRef.current.roughness = 0.15 + crackProgress * 0.2;
      materialRef.current.metalness = 0.05 + crackProgress * 0.05;
    }
  });

  return (
    <meshStandardMaterial
      ref={materialRef}
      color="#f5f0e8"
      roughness={0.15}
      metalness={0.05}
      envMapIntensity={1.2}
    />
  );
}

/* ------------------------------------------------------------------ */
/*  FRACTURED SCULPTURE COMPONENT                                      */
/* ------------------------------------------------------------------ */

function FracturedSculpture({ scrollProgress }: { scrollProgress: number }) {
  const groupRef = useRef<THREE.Group>(null);
  const piecesRef = useRef<THREE.Mesh[]>([]);
  const [pieces, setPieces] = useState<FracturePiece[]>([]);
  const [geometries, setGeometries] = useState<THREE.BufferGeometry[]>([]);

  useEffect(() => {
    const baseGeo = createSculptureGeometry();
    const fracturePieces = generateFracturePieces(baseGeo, 100);
    setPieces(fracturePieces);

    const geos = fracturePieces.map((piece) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(piece.vertices, 3));
      geo.setAttribute("normal", new THREE.Float32BufferAttribute(piece.normals, 3));
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(piece.uvs, 2));
      geo.setIndex(piece.indices);
      geo.computeVertexNormals();
      return geo;
    });
    setGeometries(geos);
  }, []);

  useFrame(() => {
    if (!piecesRef.current.length) return;

    const progress = scrollProgress;

    piecesRef.current.forEach((mesh, i) => {
      if (!mesh || !pieces[i]) return;

      const piece = pieces[i];
      const posAttr = mesh.geometry.getAttribute("position") as THREE.BufferAttribute;

      // Crack phase (0-0.4): subtle displacement
      // Break phase (0.4-1.0): pieces float away
      const crackAmount = Math.max(0, Math.min(1, (progress - piece.crackThreshold) / 0.2));
      const breakAmount = Math.max(0, Math.min(1, (progress - piece.breakThreshold) / 0.3));

      if (crackAmount > 0 || breakAmount > 0) {
        for (let j = 0; j < posAttr.count; j++) {
          const ox = piece.originalPositions[j * 3];
          const oy = piece.originalPositions[j * 3 + 1];
          const oz = piece.originalPositions[j * 3 + 2];

          // Crack displacement - slight separation
          const crackDisp = crackAmount * 0.02;
          const breakDisp = breakAmount * piece.floatSpeed * 3;

          const dir = piece.floatDirection;
          const dx = dir.x * breakDisp + (Math.random() - 0.5) * crackDisp;
          const dy = dir.y * breakDisp + (Math.random() - 0.5) * crackDisp;
          const dz = dir.z * breakDisp + (Math.random() - 0.5) * crackDisp;

          posAttr.setXYZ(j, ox + dx, oy + dy, oz + dz);
        }
        posAttr.needsUpdate = true;
        mesh.geometry.computeVertexNormals();
      }

      // Rotation for broken pieces
      if (breakAmount > 0) {
        mesh.rotation.x = piece.rotationAxis.x * breakAmount * piece.rotationSpeed * 2;
        mesh.rotation.y = piece.rotationAxis.y * breakAmount * piece.rotationSpeed * 2;
        mesh.rotation.z = piece.rotationAxis.z * breakAmount * piece.rotationSpeed * 2;
      }

      // Fade out pieces as they break
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (mat) {
        mat.opacity = Math.max(0, 1 - breakAmount * 1.5);
        mat.transparent = breakAmount > 0.3;
      }
    });
  });

  return (
    <group ref={groupRef}>
      {geometries.map((geo, i) => (
        <mesh
          key={i}
          ref={(el) => {
            if (el) piecesRef.current[i] = el;
          }}
          geometry={geo}
          position={[0, 0, 0]}
        >
          <meshStandardMaterial
            color="#f5f0e8"
            roughness={0.15}
            metalness={0.05}
            envMapIntensity={1.2}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/*  SOLAR SYSTEM                                                       */
/* ------------------------------------------------------------------ */

function SolarSystem({ visible }: { visible: boolean }) {
  const groupRef = useRef<THREE.Group>(null);
  const orbitsRef = useRef<THREE.Group[]>([]);

  const planets = useMemo(() => [
    { name: "Mercury", distance: 0.8, size: 0.06, speed: 2.5, color: "#a0a0a0" },
    { name: "Venus", distance: 1.1, size: 0.09, speed: 1.8, color: "#e8c8a0" },
    { name: "Earth", distance: 1.5, size: 0.1, speed: 1.5, color: "#4a90d9" },
    { name: "Mars", distance: 1.9, size: 0.07, speed: 1.2, color: "#c85a3e" },
    { name: "Jupiter", distance: 2.6, size: 0.22, speed: 0.7, color: "#d4a574" },
    { name: "Saturn", distance: 3.3, size: 0.19, speed: 0.5, color: "#e8d5a3" },
    { name: "Uranus", distance: 4.0, size: 0.13, speed: 0.35, color: "#7ec8c8" },
    { name: "Neptune", distance: 4.6, size: 0.12, speed: 0.25, color: "#4a6fa5" },
  ], []);

  useFrame((state) => {
    if (!groupRef.current || !visible) return;
    const t = state.clock.getElapsedTime();

    orbitsRef.current.forEach((orbit, i) => {
      if (orbit) {
        const angle = t * planets[i].speed * 0.3;
        orbit.position.x = Math.cos(angle) * planets[i].distance;
        orbit.position.z = Math.sin(angle) * planets[i].distance;
        orbit.rotation.y = t * 0.5;
      }
    });
  });

  if (!visible) return null;

  return (
    <group ref={groupRef} position={[0, 0.3, 0]}>
      {/* Sun */}
      <mesh>
        <sphereGeometry args={[0.35, 32, 32]} />
        <meshStandardMaterial
          color="#ffd700"
          emissive="#ffaa00"
          emissiveIntensity={2}
          toneMapped={false}
        />
      </mesh>
      <pointLight position={[0, 0, 0]} intensity={3} color="#ffd700" distance={20} />

      {/* Planets */}
      {planets.map((planet, i) => (
        <group
          key={planet.name}
          ref={(el) => {
            if (el) orbitsRef.current[i] = el;
          }}
        >
          <mesh>
            <sphereGeometry args={[planet.size, 16, 16]} />
            <meshStandardMaterial
              color={planet.color}
              emissive={planet.color}
              emissiveIntensity={0.3}
            />
          </mesh>
          {/* Orbit ring */}
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[planet.distance - 0.01, planet.distance + 0.01, 64]} />
            <meshBasicMaterial color="#1a3a5c" transparent opacity={0.15} side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/*  COSMIC BACKGROUND                                                  */
/* ------------------------------------------------------------------ */

function CosmicBackground({ intensity }: { intensity: number }) {
  const starsRef = useRef<THREE.Points>(null);
  const nebulaRef = useRef<THREE.Mesh>(null);

  const starPositions = useMemo(() => {
    const positions = new Float32Array(3000 * 3);
    for (let i = 0; i < 3000; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 30;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 30;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 30;
    }
    return positions;
  }, []);

  const starColors = useMemo(() => {
    const colors = new Float32Array(3000 * 3);
    for (let i = 0; i < 3000; i++) {
      const colorChoice = Math.random();
      if (colorChoice < 0.3) {
        colors[i * 3] = 0.3; colors[i * 3 + 1] = 0.5; colors[i * 3 + 2] = 1.0;
      } else if (colorChoice < 0.6) {
        colors[i * 3] = 0.8; colors[i * 3 + 1] = 0.9; colors[i * 3 + 2] = 1.0;
      } else {
        colors[i * 3] = 0.6; colors[i * 3 + 1] = 0.7; colors[i * 3 + 2] = 1.0;
      }
    }
    return colors;
  }, []);

  useFrame((state) => {
    if (starsRef.current) {
      starsRef.current.rotation.y = state.clock.getElapsedTime() * 0.02;
    }
    if (nebulaRef.current) {
      nebulaRef.current.rotation.z = state.clock.getElapsedTime() * 0.01;
    }
  });

  return (
    <group visible={intensity > 0}>
      {/* Stars */}
      <points ref={starsRef}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            count={3000}
            array={starPositions}
            itemSize={3}
          />
          <bufferAttribute
            attach="attributes-color"
            count={3000}
            array={starColors}
            itemSize={3}
          />
        </bufferGeometry>
        <pointsMaterial
          size={0.03}
          vertexColors
          transparent
          opacity={intensity * 0.8}
          sizeAttenuation
        />
      </points>

      {/* Nebula clouds */}
      <mesh ref={nebulaRef}>
        <sphereGeometry args={[6, 32, 32]} />
        <meshStandardMaterial
          color="#1a2a4a"
          transparent
          opacity={intensity * 0.3}
          side={THREE.BackSide}
          emissive="#0a1a3a"
          emissiveIntensity={intensity * 0.5}
        />
      </mesh>

      {/* Blue energy glow */}
      <mesh>
        <sphereGeometry args={[4, 32, 32]} />
        <meshStandardMaterial
          color="#0a1a3a"
          transparent
          opacity={intensity * 0.15}
          side={THREE.BackSide}
          emissive="#1a3a6a"
          emissiveIntensity={intensity * 0.8}
        />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/*  MARBLE DEBRIS                                                      */
/* ------------------------------------------------------------------ */

function MarbleDebris({ scrollProgress }: { scrollProgress: number }) {
  const debrisRef = useRef<THREE.InstancedMesh>(null);
  const count = 200;

  const { positions, rotations, speeds } = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const rot = new Float32Array(count * 3);
    const spd = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 4;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 5;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 4;
      rot[i * 3] = Math.random() * Math.PI;
      rot[i * 3 + 1] = Math.random() * Math.PI;
      rot[i * 3 + 2] = Math.random() * Math.PI;
      spd[i] = 0.2 + Math.random() * 0.8;
    }
    return { positions: pos, rotations: rot, speeds: spd };
  }, []);

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame((state) => {
    if (!debrisRef.current || scrollProgress < 0.3) return;

    const t = state.clock.getElapsedTime();
    const breakIntensity = Math.max(0, (scrollProgress - 0.3) / 0.7);

    for (let i = 0; i < count; i++) {
      const x = positions[i * 3] + Math.sin(t * speeds[i] + i) * 0.3 * breakIntensity;
      const y = positions[i * 3 + 1] + Math.cos(t * speeds[i] * 0.7 + i) * 0.2 * breakIntensity;
      const z = positions[i * 3 + 2] + Math.sin(t * speeds[i] * 0.5 + i * 2) * 0.3 * breakIntensity;

      dummy.position.set(x, y, z);
      dummy.rotation.set(
        rotations[i * 3] + t * speeds[i],
        rotations[i * 3 + 1] + t * speeds[i] * 0.8,
        rotations[i * 3 + 2] + t * speeds[i] * 0.6
      );
      const scale = 0.02 + Math.random() * 0.04;
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      debrisRef.current.setMatrixAt(i, dummy.matrix);
    }
    debrisRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={debrisRef}
      args={[undefined, undefined, count]}
      visible={scrollProgress > 0.2}
    >
      <dodecahedronGeometry args={[1, 0]} />
      <meshStandardMaterial
        color="#e8e0d4"
        roughness={0.2}
        metalness={0.1}
        transparent
        opacity={0.6}
      />
    </instancedMesh>
  );
}

/* ------------------------------------------------------------------ */
/*  CRACK LINES                                                        */
/* ------------------------------------------------------------------ */

function CrackLines({ scrollProgress }: { scrollProgress: number }) {
  const linesRef = useRef<THREE.Group>(null);

  const cracks = useMemo(() => {
    const c: { start: THREE.Vector3; end: THREE.Vector3; threshold: number }[] = [];
    // Forehead cracks
    for (let i = 0; i < 8; i++) {
      c.push({
        start: new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.8 + Math.random() * 0.3, 0.7 + Math.random() * 0.2),
        end: new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.5 + Math.random() * 0.3, 0.5 + Math.random() * 0.3),
        threshold: 0.15 + Math.random() * 0.1,
      });
    }
    // Face cracks
    for (let i = 0; i < 12; i++) {
      c.push({
        start: new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.3 + Math.random() * 0.5, 0.6 + Math.random() * 0.2),
        end: new THREE.Vector3((Math.random() - 0.5) * 0.8, -0.2 + Math.random() * 0.5, 0.4 + Math.random() * 0.3),
        threshold: 0.25 + Math.random() * 0.15,
      });
    }
    // Neck/shoulder cracks
    for (let i = 0; i < 6; i++) {
      c.push({
        start: new THREE.Vector3((Math.random() - 0.5) * 0.8, -0.3 + Math.random() * 0.3, 0.5 + Math.random() * 0.2),
        end: new THREE.Vector3((Math.random() - 0.5) * 1.0, -0.8 + Math.random() * 0.3, 0.3 + Math.random() * 0.3),
        threshold: 0.35 + Math.random() * 0.15,
      });
    }
    return c;
  }, []);

  return (
    <group ref={linesRef}>
      {cracks.map((crack, i) => {
        const visibility = Math.max(0, Math.min(1, (scrollProgress - crack.threshold) / 0.15));
        if (visibility <= 0) return null;

        const points = [crack.start, crack.end];
        const geometry = new THREE.BufferGeometry().setFromPoints(points);

        return (
          <primitive key={i} object={new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: "#1a3a5c", transparent: true, opacity: visibility * 0.8 }))} />
        );
      })}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/*  CAMERA CONTROLLER                                                  */
/* ------------------------------------------------------------------ */

function CameraController({ scrollProgress }: { scrollProgress: number }) {
  const { camera } = useThree();
  const mouseRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      mouseRef.current.x = (e.clientX / window.innerWidth - 0.5) * 2;
      mouseRef.current.y = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener("mousemove", handleMouseMove);
    return () => window.removeEventListener("mousemove", handleMouseMove);
  }, []);

  useFrame(() => {
    const targetZ = 3.5 - scrollProgress * 2;
    const targetY = scrollProgress * 0.5;

    // Mouse influence
    const mouseX = mouseRef.current.x * 0.3;
    const mouseY = mouseRef.current.y * 0.2;

    camera.position.x += (mouseX - camera.position.x) * 0.02;
    camera.position.y += (targetY + mouseY - camera.position.y) * 0.02;
    camera.position.z += (targetZ - camera.position.z) * 0.02;

    camera.lookAt(0, scrollProgress * 0.2, 0);
  });

  return null;
}

/* ------------------------------------------------------------------ */
/*  MAIN SCENE                                                         */
/* ------------------------------------------------------------------ */

function Scene({ scrollProgress }: { scrollProgress: number }) {
  const cosmicIntensity = Math.max(0, (scrollProgress - 0.4) / 0.6);
  const solarSystemVisible = scrollProgress > 0.5;

  return (
    <>
      <CameraController scrollProgress={scrollProgress} />

      {/* Lighting */}
      <ambientLight intensity={0.3 + cosmicIntensity * 0.5} color={cosmicIntensity > 0.3 ? "#1a3a6a" : "#ffffff"} />
      <directionalLight
        position={[3, 4, 5]}
        intensity={1.2 - cosmicIntensity * 0.3}
        color="#ffffff"
        castShadow
      />
      <directionalLight
        position={[-3, 2, -2]}
        intensity={0.4}
        color="#a0c8ff"
      />
      <pointLight position={[0, 2, 2]} intensity={0.8} color="#ffffff" />
      <pointLight position={[0, -1, -2]} intensity={0.3} color="#1a3a5c" />

      {/* Blue ambient for cosmic phase */}
      {cosmicIntensity > 0 && (
        <pointLight
          position={[0, 0, 0]}
          intensity={cosmicIntensity * 2}
          color="#1a4a8a"
          distance={10}
        />
      )}

      {/* Environment */}
      <Environment preset="studio" />

      {/* Sculpture */}
      <FracturedSculpture scrollProgress={scrollProgress} />

      {/* Crack lines */}
      <CrackLines scrollProgress={scrollProgress} />

      {/* Cosmic background */}
      <CosmicBackground intensity={cosmicIntensity} />

      {/* Solar System */}
      <SolarSystem visible={solarSystemVisible} />

      {/* Marble debris */}
      <MarbleDebris scrollProgress={scrollProgress} />

      {/* Fog for depth */}
      <fog attach="fog" args={["#0a0a0f", 8, 25]} />
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  MAIN EXPORT                                                        */
/* ------------------------------------------------------------------ */

export default function SculptureScene() {
  const [scrollProgress, setScrollProgress] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleScroll = () => {
      const scrollHeight = document.documentElement.scrollHeight - window.innerHeight;
      const progress = Math.min(1, Math.max(0, window.scrollY / scrollHeight));
      setScrollProgress(progress);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <div ref={containerRef} className="hero-canvas">
      <Canvas
        camera={{ position: [0, 0, 3.5], fov: 45, near: 0.1, far: 100 }}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.2 }}
        style={{ background: "#0a0a0f" }}
      >
        <Scene scrollProgress={scrollProgress} />
      </Canvas>
    </div>
  );
}
