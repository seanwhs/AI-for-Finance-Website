import { useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Stars } from "@react-three/drei";
import * as THREE from "three";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/* ---------------- educational design ----------------
 * You ARE the trading agent. Lanes = market states; orbs = alpha signals;
 * red blocks = drawdown events; the epsilon meter forces the classic
 * explore/exploit trade-off: with probability ε the agent takes a RANDOM
 * action (your hands are overridden for a beat). Post-run debrief maps the
 * experience to Main Book Chapters 7–10. */

type Phase = "idle" | "running" | "over";

interface Entity {
  id: number;
  kind: "alpha" | "risk" | "noise";
  lane: number;
  z: number;
  collided?: boolean;
}

const LANES = [-2.4, 0, 2.4];
const SPAWN_Z = -70;
const DESPAWN_Z = 8;
const MAX_DD = 3;

export default function Game() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [epsilon, setEpsilon] = useState(0.12);
  const [hud, setHud] = useState({ alpha: 0, dd: 0, speed: 18, distance: 0 });
  const [result, setResult] = useState({ alpha: 0, dd: 0, distance: 0, epsilon: 0.12 });
  const control = useRef<{ left: boolean; right: boolean; tap: number }>({ left: false, right: false, tap: 0 });

  // keyboard controls
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" || e.key.toLowerCase() === "a") control.current.left = true;
      if (e.key === "ArrowRight" || e.key.toLowerCase() === "d") control.current.right = true;
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" || e.key.toLowerCase() === "a") control.current.left = false;
      if (e.key === "ArrowRight" || e.key.toLowerCase() === "d") control.current.right = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  const start = () => {
    setHud({ alpha: 0, dd: 0, speed: 18, distance: 0 });
    setResult({ alpha: 0, dd: 0, distance: 0, epsilon });
    setPhase("running");
  };

  return (
    <div className="container py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Alpha Runner — the RL loop, felt in 3D</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Collect <span className="font-semibold text-gold">alpha orbs</span> (+10), avoid{" "}
            <span className="font-semibold text-[#B85450]">drawdown events</span> (+1 DD, three ends the run).
            Move with ←/→ or A/D — or tap the screen sides. The ε meter occasionally overrides your choice
            with a random action: that is <em>exploration</em>.
          </p>
        </div>
        <Badge variant="draft">Reinforces Chapters 7–10</Badge>
      </div>

      <div className="relative h-[560px] overflow-hidden rounded-2xl border border-gold/40 bg-[#0b1220]">
        <Canvas
          camera={{ position: [0, 4.2, 9], fov: 60 }}
          dpr={[1, 2]}
          onPointerDown={(e) => {
            // tap or click the left/right half to change lane
            const box = e.currentTarget.getBoundingClientRect();
            control.current[e.clientX < box.left + box.width / 2 ? "left" : "right"] = true;
          }}
        >
          <fog attach="fog" args={["#0b1220", 26, 92]} />
          <ambientLight intensity={0.5} />
          <directionalLight position={[6, 10, 4]} intensity={1.1} />
          <Stars radius={90} depth={40} count={1800} factor={4} fade speed={0.6} />
          <Scene
            phase={phase}
            epsilon={epsilon}
            control={control}
            onHud={(h) => setHud(h)}
            onOver={(r) => {
              setResult({ ...r, epsilon });
              setPhase("over");
            }}
          />
        </Canvas>

        {/* HUD */}
        <div className="pointer-events-none absolute left-4 top-4 flex gap-4 text-white">
          <div className="rounded-lg bg-black/45 px-3 py-1.5 backdrop-blur">
            <span className="text-xs text-white/60">ALPHA</span>{" "}
            <span className="font-mono text-lg font-bold text-gold">{hud.alpha}</span>
          </div>
          <div className="rounded-lg bg-black/45 px-3 py-1.5 backdrop-blur">
            <span className="text-xs text-white/60">DRAWDOWN</span>{" "}
            <span className="font-mono text-lg font-bold text-[#e07b7b]">{hud.dd}/{MAX_DD}</span>
          </div>
          <div className="rounded-lg bg-black/45 px-3 py-1.5 backdrop-blur">
            <span className="text-xs text-white/60">SPEED</span>{" "}
            <span className="font-mono text-lg">{Math.round(hud.speed)}</span>
          </div>
        </div>
        <div className="pointer-events-none absolute right-4 top-4 rounded-lg bg-black/45 px-3 py-1.5 text-white backdrop-blur">
          <span className="text-xs text-white/60">ε EXPLORATION</span>{" "}
          <span className="font-mono text-lg font-bold text-[#8ec2d5]">{epsilon.toFixed(2)}</span>
        </div>

        {/* idle / over overlays */}
        {phase === "idle" && (
          <div className="absolute inset-0 flex overflow-y-auto p-3 bg-black/55 backdrop-blur-sm">
            <div className="m-auto max-w-md rounded-2xl border border-gold/40 bg-ink/90 p-7 text-center text-white">
              <p className="text-lg font-bold text-gold">You are the trading agent</p>
              <p className="mt-2 text-sm leading-6 text-white/75">
                Steer across three lanes. Gold orbs are alpha signals; red blocks are drawdown events.
                The ε meter overrides you with a random action now and then — feel why exploration has a cost.
              </p>
              <div className="mt-5">
                <label className="text-xs text-white/60">Exploration rate ε: {epsilon.toFixed(2)}</label>
                <input
                  type="range" min={0} max={0.35} step={0.01} value={epsilon}
                  onChange={(e) => setEpsilon(parseFloat(e.target.value))}
                  className="mt-2 w-full accent-[#C9A84C]"
                />
              </div>
              <Button variant="gold" className="mt-5" onClick={start}>Start run</Button>
              <p className="mt-3 text-[11px] text-white/50">←/→ or A/D · tap screen sides on mobile</p>
            </div>
          </div>
        )}
        {phase === "over" && (
          <div className="absolute inset-0 flex overflow-y-auto p-3 bg-black/65 backdrop-blur-sm">
            <div className="m-auto max-w-lg rounded-2xl border border-gold/40 bg-ink/95 p-7 text-white">
              <p className="text-lg font-bold text-gold">Run debrief</p>
              <div className="mt-3 grid grid-cols-3 gap-3 text-center">
                <div className="rounded-lg bg-white/5 p-3"><p className="font-mono text-xl font-bold text-gold">{result.alpha}</p><p className="text-[11px] text-white/60">alpha</p></div>
                <div className="rounded-lg bg-white/5 p-3"><p className="font-mono text-xl font-bold text-[#e07b7b]">{result.dd}</p><p className="text-[11px] text-white/60">drawdowns</p></div>
                <div className="rounded-lg bg-white/5 p-3"><p className="font-mono text-xl font-bold text-[#8ec2d5]">{Math.round(result.distance)}</p><p className="text-[11px] text-white/60">distance</p></div>
              </div>
              <ul className="mt-4 space-y-2 text-[13px] leading-6 text-white/75">
                <li>• Your score is a <strong>reward signal</strong> — exactly what RL maximizes (Ch. 7: “you get what you reward”).</li>
                <li>• The ε overrides were <strong>exploration</strong>. Raise ε and you sampled more lanes but banked less alpha; lower ε and you exploited a habit that drift events punished.</li>
                <li>• Three drawdowns ended the run: a <strong>position/risk limit</strong> — the guardrails of Chapter 11, in game form.</li>
                <li>• A good “agent” here, like a real one, is judged over many runs — one lucky streak is an anecdote (Ch. 9: five seeds).</li>
              </ul>
              <div className="mt-5 flex gap-3">
                <Button variant="gold" onClick={start}>Run again</Button>
                <Button variant="outline" className="border-white/25 bg-transparent text-white hover:bg-white/10" onClick={() => setPhase("idle")}>
                  Adjust ε
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* concept cards */}
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {[
          { t: "State → Action → Reward", d: "Lane geometry is your state; lane changes are actions; orbs and drawdowns are the reward. That loop is Chapter 7's MDP." },
          { t: "Exploration vs exploitation", d: "ε forces random actions — the DQN epsilon-greedy policy made tangible. Tune it in Chapter 7's Lab 6–7." },
          { t: "Risk limits end runs", d: "Three drawdowns stop the episode: position caps and kill switches (Ch. 11) exist because markets, like this canyon, punish recklessness." },
        ].map((c) => (
          <Card key={c.t}>
            <CardHeader><CardTitle className="text-base">{c.t}</CardTitle></CardHeader>
            <CardContent><p className="text-sm leading-6 text-muted-foreground">{c.d}</p></CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

/* ================= 3D scene ================= */

function Scene({
  phase,
  epsilon,
  control,
  onHud,
  onOver,
}: {
  phase: Phase;
  epsilon: number;
  control: MutableRefObject<{ left: boolean; right: boolean; tap: number }>;
  onHud: (h: { alpha: number; dd: number; speed: number; distance: number }) => void;
  onOver: (r: { alpha: number; dd: number; distance: number }) => void;
}) {
  const lane = useRef(1);
  const x = useRef(0);
  const entities = useRef<Entity[]>([]);
  const nextId = useRef(1);
  const state = useRef({ alpha: 0, dd: 0, speed: 18, distance: 0, epsilonTimer: 0, forcedLane: -1, lastHud: 0 });
  const playerRef = useRef<THREE.Group>(null);
  const groupRefs = useRef(new Map<number, THREE.Group>());
  const [, forceRender] = useState(0); // entity list additions re-render meshes

  const spawn = (kind: Entity["kind"]) => {
    const lane = Math.floor(Math.random() * 3);
    entities.current.push({ id: nextId.current++, kind, lane, z: SPAWN_Z - Math.random() * 12 });
  };

  const reset = () => {
    entities.current = [];
    state.current = { alpha: 0, dd: 0, speed: 18, distance: 0, epsilonTimer: 0, forcedLane: -1, lastHud: 0 };
    lane.current = 1;
    x.current = 0;
    for (let i = 0; i < 5; i++) spawn("alpha");
    for (let i = 0; i < 3; i++) spawn("risk");
    forceRender((v) => v + 1);
  };

  useEffect(() => {
    if (phase === "running") reset();
    if (phase === "idle") entities.current = [];
  }, [phase]);

  useFrame((_, deltaRaw) => {
    if (phase !== "running") return;
    const s = state.current;
    const delta = Math.min(deltaRaw, 0.05); // clamp tab-switch jumps
    s.speed = Math.min(40, s.speed + delta * 0.35);
    s.distance += s.speed * delta;

    // lane control (keyboard) with epsilon-greedy override
    if (control.current.left && s.forcedLane < 0) lane.current = Math.max(0, lane.current - 1);
    if (control.current.right && s.forcedLane < 0) lane.current = Math.min(2, lane.current + 1);
    control.current.left = false;
    control.current.right = false;
    if (s.forcedLane >= 0) {
      lane.current = s.forcedLane;
      s.epsilonTimer -= delta;
      if (s.epsilonTimer <= 0) s.forcedLane = -1;
    } else if (Math.random() < epsilon * delta * 2.2) {
      s.forcedLane = Math.floor(Math.random() * 3); // exploration override
      s.epsilonTimer = 0.55;
    }

    // smooth horizontal movement
    const target = LANES[lane.current];
    x.current += (target - x.current) * Math.min(1, delta * 12);
    if (playerRef.current) {
      playerRef.current.position.x = x.current;
      playerRef.current.position.z = 5.5;
      playerRef.current.rotation.z = (target - x.current) * -0.18;
    }

    // move entities
    for (const e of entities.current) e.z += s.speed * delta;
    const before = entities.current.length;
    entities.current = entities.current.filter((e) => {
      if (e.z > DESPAWN_Z) {
        spawn(Math.random() < 0.42 ? "alpha" : Math.random() < 0.6 ? "risk" : "noise");
        return false;
      }
      return true;
    });
    if (entities.current.length !== before) forceRender((v) => v + 1);

    // collisions: same lane, z window around the player
    for (const e of entities.current) {
      if (e.z > 4.4 && e.z < 6.6 && e.lane === lane.current) {
        if (e.kind === "alpha" && !e.collided) { e.collided = true; s.alpha += 10; }
        else if (e.kind === "risk" && !e.collided) { e.collided = true; s.dd += 1; s.speed = Math.max(18, s.speed - 3); }
        else if (e.kind === "noise" && !e.collided) { e.collided = true; s.alpha += 2; }
      }
    }

    if (s.dd >= MAX_DD) {
      onOver({ alpha: s.alpha, dd: s.dd, distance: s.distance });
      return;
    }

    // throttled HUD updates
    if (performance.now() - s.lastHud > 120) {
      s.lastHud = performance.now();
      onHud({ alpha: s.alpha, dd: s.dd, speed: s.speed, distance: s.distance });
    }
  });

  return (
    <>
      <Ground />
      <group ref={playerRef}>
        <mesh castShadow position={[0, 0.55, 0]}>
          <capsuleGeometry args={[0.34, 0.6, 6, 14]} />
          <meshStandardMaterial color="#C9A84C" metalness={0.55} roughness={0.3} emissive="#4a3d15" />
        </mesh>
        <mesh position={[0, 1.15, -0.15]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.22, 0.045, 10, 28]} />
          <meshStandardMaterial color="#F5F2E8" emissive="#C9A84C" emissiveIntensity={0.35} />
        </mesh>
        <pointLight position={[0, 1.6, 0]} intensity={12} distance={9} color="#e6c877" />
      </group>
      {entities.current.map((e) => (
        <EntityMesh key={e.id} e={e} />
      ))}
    </>
  );
}


function EntityMesh({ e }: { e: Entity }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!ref.current) return;
    ref.current.position.z = e.z;
    ref.current.position.x = LANES[e.lane];
    ref.current.rotation.y += 0.03;
  });
  return (
    <group ref={ref} position={[LANES[e.lane], 0.7, e.z]}>
      {e.kind === "alpha" && (
        <mesh scale={e.collided ? 0.01 : 1}>
          <octahedronGeometry args={[0.42]} />
          <meshStandardMaterial color="#C9A84C" emissive="#a8842c" emissiveIntensity={0.9} metalness={0.6} roughness={0.2} />
        </mesh>
      )}
      {e.kind === "risk" && (
        <mesh scale={e.collided ? 0.01 : 1}>
          <boxGeometry args={[0.9, 0.9, 0.9]} />
          <meshStandardMaterial color="#B85450" emissive="#5c1f1c" emissiveIntensity={0.5} roughness={0.5} />
        </mesh>
      )}
      {e.kind === "noise" && (
        <mesh scale={e.collided ? 0.01 : 1}>
          <sphereGeometry args={[0.3, 14, 14]} />
          <meshStandardMaterial color="#8a93a6" transparent opacity={0.75} />
        </mesh>
      )}
    </group>
  );
}

function Ground() {
  const grid = useMemo(() => new THREE.GridHelper(220, 110, "#24344d", "#16233a"), []);
  grid.position.z = -60;
  return (
    <group>
      <primitive object={grid} position={[0, 0, -55]} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, -55]} receiveShadow>
        <planeGeometry args={[220, 220]} />
        <meshStandardMaterial color="#0b1220" />
      </mesh>
    </group>
  );
}
