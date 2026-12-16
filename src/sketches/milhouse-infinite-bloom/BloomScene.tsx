import React, {useEffect, useMemo, useRef, useState} from 'react';
import {AbsoluteFill, useDelayRender} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {useFrame, type RenderCallback} from '@react-three/fiber';
import {
  Color, Euler, Group, HalfFloatType, LoadingManager, NoBlending, NoToneMapping,
  PerspectiveCamera, Vector2, Vector3, WebGLRenderTarget,
} from 'three';
import {RectAreaLightUniformsLib} from 'three/addons/lights/RectAreaLightUniformsLib.js';
import {FBXLoader} from 'three/addons/loaders/FBXLoader.js';
import {useBeat} from '../../beat/BeatContext';
import {Filaments} from './Filaments';
import {Vortex} from './Vortex';
import {between, choreography, diveFor, gravity, performanceTimes} from './motion';
import {useCanvas} from '../canvas';
import {useAsset} from '../define';
import {sliceModel, type Model} from '../milhouse-portal-dive/sliceGeometry';
import {createPerformance, SOURCE_DURATION} from '../milhouse-portal-dive/animation';
import {portalGeometry} from '../milhouse-portal-dive/portalGeometry';
import {projectCut} from '../milhouse-portal-dive/projectCut';
import {portalDiveSettings} from '../milhouse-portal-dive/sketch';
import type {Props as Settings} from './sketch';

const [modelFile] = portalDiveSettings.assets;
type Props = Settings & {backdrop: React.ReactNode; destinationBackdrop: React.ReactNode};

let modelPromise: Promise<Group> | undefined;
function loadModel(src: string) {
  return modelPromise ??= new Promise<Group>((resolve, reject) => {
    const manager = new LoadingManager();
    let root: Group | undefined;
    manager.onLoad = () => {if (root) resolve(root);};
    manager.onError = (url) => reject(new Error(`Milhouse model/texture is missing: ${url}`));
    new FBXLoader(manager).load(src, model => {root = model;}, undefined, reject);
  }).catch(error => {modelPromise = undefined; throw error;});
}

function useModel() {
  const {src} = useAsset(modelFile);
  const {delayRender, continueRender, cancelRender} = useDelayRender();
  const [hold] = useState(() => delayRender('Loading Milhouse model and embedded palette'));
  const [root, setRoot] = useState<Group | null>(null);
  useEffect(() => {
    let active = true;
    loadModel(src).then(model => {if (active) setRoot(model);}, error => {if (active) cancelRender(error);});
    return () => {active = false; continueRender(hold);};
  }, [src, hold, continueRender, cancelRender]);
  useEffect(() => {if (root) continueRender(hold);}, [root, hold, continueRender]);
  return root;
}

const portalVertex = `
  varying vec2 fieldUv;
  varying vec4 screen;
  void main() {
    fieldUv = uv;
    screen = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position = screen;
  }
`;
const portalFragment = `
  uniform sampler2D field, destination;
  uniform vec3 rimColor, echoColor;
  uniform vec2 center;
  uniform float rush, windowScale, clock, handoff;
  uniform bool entrance;
  varying vec2 fieldUv;
  varying vec4 screen;
  void main() {
    vec2 distanceField = texture2D(field, fieldUv).rg;
    vec2 screenUv = screen.xy / screen.w * 0.5 + 0.5;
    vec2 imageUv = (screenUv - center) / windowScale + 0.5;
    vec4 room = texture2D(destination, imageUv);
    float bounds = min(min(imageUv.x, 1.0 - imageUv.x), min(imageUv.y, 1.0 - imageUv.y));
    float window = float(entrance) * smoothstep(0.0, 0.08, bounds);
    float crossing = entrance ? handoff : 0.0;
    float rim = 1.0 - smoothstep(0.012, 0.06, distanceField.g * (1.0 + 1.5 * crossing));
    float band = pow(0.5 + 0.5 * cos(6.28318 * (distanceField.r * 3.0 - clock)), 10.0);
    vec3 led = mix(rimColor, echoColor, smoothstep(0.22, 0.78, 0.5 + 0.5 * sin(fieldUv.x * 19.0)));
    vec3 base = vec3(0.018, 0.003, 0.043);
    float edge = max(rim, band * (1.0 - distanceField.r) * 0.37 * (1.0 - crossing));
    // Sweep narrow contour bands outward through the per-island distance field.
    float depth = distanceField.r;
    float echo = pow(0.5 + 0.5 * cos(6.28318 * (depth * 4.0 + rush * 2.5)), 6.0);
    float glow = echo * sin(3.14159 * rush) * (1.0 - smoothstep(0.21, 0.68, depth));
    edge = max(edge, glow * 0.82 * float(entrance));
    vec4 interior = entrance ? room * window : vec4(base, 1.0);
    vec4 color = mix(interior, vec4(led, 1.0), edge);
    gl_FragColor = vec4(color.rgb / max(color.a, 0.0001), color.a);
    #include <colorspace_fragment>
    gl_FragColor.rgb *= gl_FragColor.a;
  }
`;

const DrawScene: React.FC<{draw: RenderCallback}> = ({draw}) => {
  useFrame(draw, 1);
  return null;
};

function splitPose(model: Model) {
  const [lower, upper] = sliceModel(model, 2);
  return {
    lower,
    upper,
    dispose() {
      lower.surface.dispose();
      lower.caps.dispose();
      upper.surface.dispose();
      upper.caps.dispose();
    },
  };
}

function portalFaces(pose: ReturnType<typeof splitPose>) {
  const entry = portalGeometry(pose.lower.caps);
  const echo = portalGeometry(pose.upper.caps);
  return {
    entry,
    echo,
    dispose() {
      for (const face of [entry, echo]) {
        face.geometry.dispose();
        face.texture.dispose();
      }
    },
  };
}

const Studio: React.FC<{root: Group; props: Props}> = ({root, props}) => {
  const {barIndex, barPhase: phase, totalBeats, beatsPerBar, effectiveBpm} = useBeat();
  const {width, height, aspect} = useCanvas();
  const dive = diveFor(barIndex);
  const direction = Math.sign(dive.angle);
  const {open, kick, squash, plunge, recoil, approach, handoff} =
    choreography(phase, props.diveStart, props.splitImpulse * dive.impact);
  const {wave, orbit, bank, force} = gravity(phase, plunge, props.inwardPull * dive.pull, props.rollAmount, dive.angle);
  const arrived = plunge >= 0.995;
  const outgoing = useRef<Group>(null);
  const incoming = useRef<Group>(null);
  const performance = useMemo(() => createPerformance(root, 0, SOURCE_DURATION), [root]);
  useEffect(() => () => performance.material.dispose(), [performance]);
  const times = performanceTimes(barIndex, phase, totalBeats / beatsPerBar,
    beatsPerBar * 60 / effectiveBpm, props.sourceIn, props.sourceOut);
  const pose = useMemo(() => splitPose(performance.sample(times.outgoing / SOURCE_DURATION)),
    [performance, times.outgoing]);
  useEffect(() => () => pose.dispose(), [pose]);
  const showGates = open > 0;
  const guest = useMemo(() => showGates
    ? sliceModel(performance.sample(times.incoming / SOURCE_DURATION), 1)[0] : null,
  [performance, times.incoming, showGates]);
  useEffect(() => () => {guest?.surface.dispose(); guest?.caps.dispose();}, [guest]);
  const faces = useMemo(() => showGates ? portalFaces(pose) : null, [pose, showGates]);
  useEffect(() => () => faces?.dispose(), [faces]);

  // Use the same output aspect and cap the offscreen pass at one megapixel.
  const scale = Math.min(1, Math.sqrt(1_048_576 / (width * height)));
  const target = useMemo(() => new WebGLRenderTarget(
    Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)),
    {type: HalfFloatType},
  ), [width, height, scale]);
  useEffect(() => () => target.dispose(), [target]);
  const fov = 37;
  const distance = Math.max(11.8, 7.5 / aspect);
  const hero = useMemo(() => {
    const camera = new PerspectiveCamera(fov, aspect, 0.01, Math.max(150, distance + 80));
    camera.position.set(-0.21, 0.9 + distance * 0.13, distance);
    camera.lookAt(-0.21, 0.35, 0);
    camera.updateMatrixWorld();
    return camera;
  }, [aspect, distance]);
  // A tight split can leave the upper half hanging in the lens at arrival.
  // Carry its existing sideways motion through the plunge to clear the opening.
  const slide = props.slide * dive.travel + Math.max(0, 1.55 - props.slide * dive.travel) * between(plunge, 0.1, 0.7);
  const lowerY = pose.lower.center - 2.5 + recoil;
  const cap = faces?.entry;
  const entry = cap ? cap.entry.clone().add(new Vector3(0, lowerY, 0)) : new Vector3();
  const revealPosition = new Vector3(0, 7.2, Math.max(8.6, 5.8 / aspect));
  const crossing = entry.clone().add(new Vector3(0, 3.3, 3.5));
  const aim = new Vector3(-0.21, 0.35, 0).lerp(new Vector3(0, 0.95, 0), approach);
  // Follow some of the upper half's lateral travel while the split is on screen.
  aim.x += open * props.slide * dive.travel * 0.33;
  // Counterframe unusually wide separations without moving the default shot.
  aim.y += 0.56 * Math.max(0, open * props.lift * dive.lift - 2.65);
  aim.x += 0.18 * Math.max(0, open * slide - 1.8);
  aim.lerp(entry, between(plunge, 0, 0.57));
  const cameraPosition = hero.position.clone().lerp(revealPosition, approach).lerp(crossing, plunge);
  cameraPosition.x += direction * 1.85 * orbit * (1 - plunge);
  aim.x -= direction * 0.33 * Math.sin(Math.PI * between(plunge, 0, 0.76));
  const cameraView = hero.clone();
  cameraView.position.copy(cameraPosition);
  cameraView.lookAt(aim);
  cameraView.rotateZ(bank);
  // Give the spring room at the limits of the Studio lift and slide controls.
  const excess = Math.max(0, open * props.lift * dive.lift - 2.2, open * slide - 1.8);
  cameraView.fov += (4 * orbit + 6 * excess + 3 * Math.max(0, excess - 0.45)) * (1 - plunge);
  const endZoom = 4 / Math.max(0.025, cap?.clearance ?? 1) * Math.max(1, aspect);
  cameraView.zoom = endZoom ** (plunge ** 1.13);
  cameraView.updateProjectionMatrix();
  cameraView.updateMatrixWorld();
  const projectedEntry = entry.clone().project(cameraView);

  const tilt = new Euler(-(0.39 + 0.45 * approach) * Math.min(1.12, open),
    0.15 * kick, -0.23 * open - 0.09 * kick);
  const offset = new Vector3(open * slide, open * props.lift * dive.lift, 0);
  const top = entry.clone().setY(0).applyEuler(tilt).add(offset).project(cameraView);
  const centerX = (projectedEntry.x + 1) / 2;
  const centerY = (1 - projectedEntry.y) / 2;
  const windowScale = 0.085 + 0.915 * between(plunge, 0, 0.97) ** 1.5;
  const aperture = cap && props.destinationBackdrop && !arrived
    ? projectCut(cap.geometry, lowerY, cameraView, width, height, centerX, centerY)
    : undefined;

  // Independent geometry keeps the preview advancing through the final frames.
  const draw: RenderCallback = ({gl, scene}) => {
    if (incoming.current && outgoing.current) {
      const previousTarget = gl.getRenderTarget();
      const front = outgoing.current, back = incoming.current;
      try {
        front.visible = false;
        back.visible = true;
        if (!arrived) gl.setRenderTarget(target);
        gl.render(scene, hero);
      } finally {
        gl.setRenderTarget(previousTarget);
        front.visible = true;
        back.visible = false;
      }
      if (arrived) return;
    }
    gl.render(scene, cameraView);
  };

  const gateMaterial = (face: ReturnType<typeof portalGeometry>, entrance: boolean) => ({
    vertexShader: portalVertex,
    fragmentShader: portalFragment,
    blending: NoBlending,
    uniforms: {
      field: {value: face.texture}, destination: {value: target.texture},
      rimColor: {value: new Color(props.rimColor)}, echoColor: {value: new Color(props.echoColor)},
      center: {value: new Vector2(projectedEntry.x * 0.5 + 0.5, projectedEntry.y * 0.5 + 0.5)},
      rush: {value: between(plunge, 0.26, 0.9)},
      windowScale: {value: windowScale}, clock: {value: phase * 3},
      handoff: {value: entrance ? handoff : 0}, entrance: {value: entrance},
    },
  });

  return <>
    {!arrived && props.backdrop && <Vortex {...{centerX, centerY, force, wave, direction}}>
      {props.backdrop}
    </Vortex>}
    {showGates && phase < 0.79 && <Filaments {...{phase, centerX, centerY, direction}}
      topX={(1 + top.x) * width / 2} topY={(1 - top.y) * height / 2}
      rimColor={props.rimColor} echoColor={props.echoColor} shards={dive.name === 'Rupture' && props.inwardPull > 0} />}
    {props.destinationBackdrop && (arrived || aperture) && <AbsoluteFill style={{
      clipPath: aperture?.clipPath, overflow: 'hidden',
    }}>
      <AbsoluteFill style={aperture ? {
        translate: `${(centerX - 0.5) * width}px ${(centerY - 0.5) * height}px`,
        scale: Math.max(windowScale, aperture.coverScale),
      } : undefined}>{props.destinationBackdrop}</AbsoluteFill>
    </AbsoluteFill>}
    <ThreeCanvas width={width} height={height}
      camera={{fov: 37, near: 0.01, far: Math.max(150, 7.5 / aspect + 80)}}
      gl={{alpha: true, antialias: true, preserveDrawingBuffer: true}}
      onCreated={({gl}) => {
        RectAreaLightUniformsLib.init();
        gl.toneMapping = NoToneMapping;
      }}>
      <DrawScene draw={draw} />
      <ambientLight intensity={0.28} color="#e7deed" />
      <rectAreaLight position={[-4.5, 5, 6]} width={4.5} height={6}
        intensity={7.5} color="#fff0dc" onUpdate={light => light.lookAt(0, 0, 0)} />
      <rectAreaLight position={[4.5, 1.5, 5]} width={3.5} height={5}
        intensity={3.3} color="#eef0ff" onUpdate={light => light.lookAt(0, -0.2, 0)} />
      <rectAreaLight position={[3.5, 3.5, -4]} width={2} height={5}
        intensity={9} color="#c9d4ff" onUpdate={light => light.lookAt(0, 0.4, 0)} />
      {guest && <group ref={incoming} visible={false}>
        <mesh geometry={guest.surface} material={performance.material} position-y={guest.center - 2.5} />
      </group>}
      <group ref={outgoing} scale={[1 + 0.05 * squash, 1 - 0.08 * squash, 1]}>
        <mesh geometry={pose.lower.surface} material={performance.material} position-y={lowerY} />
        {faces && <mesh geometry={faces.entry.geometry} position-y={lowerY}>
          <shaderMaterial {...gateMaterial(faces.entry, true)} />
        </mesh>}
        <group position={offset} rotation={tilt}>
          <mesh geometry={pose.upper.surface} material={performance.material} position-y={pose.upper.center - 2.5} />
          {faces && <mesh geometry={faces.echo.geometry} position-y={pose.upper.center - 2.5}>
            <shaderMaterial {...gateMaterial(faces.echo, false)} />
          </mesh>}
        </group>
      </group>
    </ThreeCanvas>
  </>;
};

export const BloomScene: React.FC<Props> = props => {
  const root = useModel();
  return root && <Studio root={root} props={props} />;
};
