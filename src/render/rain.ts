// Falling rain: a box of streaks that travels with the camera while each drop stays put in the world, so driving faster
// makes the rain lean and lengthen the way it does on a real windscreen camera.
import * as THREE from 'three/webgpu';
import { enc, film, keepDistance, look, T } from './shade.ts';
import type { Stage } from './stage.ts';
type N = any;
const {
  attribute,
  cameraProjectionMatrix,
  cameraViewMatrix,
  clamp,
  cross,
  dot,
  float,
  Fn,
  fract,
  length,
  max,
  mix,
  normalize,
  smoothstep,
  step,
  uniform,
  varying,
  vec3,
  vec4,
} = T;

const DROPS = 3200,
  BOX = new THREE.Vector3(34, 15, 34);

export class Rain {
  /** 0 dry, 1 pouring. */ readonly heavy = uniform(0) as N;
  /** 1 under a roof. */ readonly roof = uniform(0) as N;
  private eye = uniform(new THREE.Vector3()) as N;
  private lead = uniform(new THREE.Vector3()) as N;
  private drift = uniform(new THREE.Vector3()) as N;
  private mesh: THREE.Mesh;
  private was = new THREE.Vector3();
  private ready = false;
  private stage: Stage;

  constructor(stage: Stage) {
    this.stage = stage;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const seeds = new Float32Array(DROPS * 4);
    let s = 7;
    for (let i = 0; i < seeds.length; i++) {
      s = (s * 16807) % 2147483647;
      seeds[i] = s / 2147483647;
    }
    g.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4));
    g.instanceCount = DROPS;
    const P = attribute('position', 'vec3'),
      seed = attribute('seed', 'vec4'),
      box = vec3(BOX.x, BOX.y, BOX.z),
      fall = vec3(1.4, -10.5, 0.8).mul(seed.w.mul(0.3).add(0.85));
    const middle = this.eye.add(this.lead),
      place = Fn(() =>
        fract(seed.xyz.add(fall.mul(look.time).div(box)).sub(middle.div(box)))
          .sub(0.5)
          .mul(box)
          .add(middle),
      )() as N;
    const head = varying(place).toVar(),
      dist = length(place.sub(this.eye)),
      way = fall.sub(this.drift),
      tail = place.sub(way.mul(1 / 38)),
      across = normalize(cross(way, place.sub(this.eye)).add(vec3(0.00001, 0, 0)));
    const wide = max(float(0.005), dist.mul(look.sharp).mul(0.8)),
      at = mix(place, tail, P.y).add(across.mul(P.x).mul(wide)),
      m = new THREE.NodeMaterial();
    void head;
    m.name = 'rain';
    m.side = THREE.DoubleSide;
    m.transparent = true;
    m.depthWrite = false;
    keepDistance(m);
    m.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(at, 1));
    const lamps = varying(Fn(() => stage.light.lampsAt(place))()),
      show = varying(
        step(seed.y.mul(0.94), this.heavy)
          .mul(smoothstep(0.7, 2.4, dist))
          .mul(smoothstep(17, 9, dist))
          .mul(float(1).sub(this.roof)),
      ),
      side = varying(P.xy);
    const gleam = varying(max(dot(normalize(place.sub(this.eye)), look.sun), 0).pow(6));
    m.fragmentNode = Fn(() => {
      const c = look.skyAmb
          .mul(0.95)
          .add(lamps.mul(0.75))
          .add(look.sunCol.mul(look.sunOn).mul(gleam).mul(0.6)),
        a = show
          .mul(smoothstep(1, 0.2, side.x.abs()))
          .mul(smoothstep(0, 0.12, side.y))
          .mul(smoothstep(1, 0.55, side.y));
      return vec4(enc(film(c)), clamp(a.mul(0.6), 0, 1));
    })();
    this.mesh = new THREE.Mesh(g, m);
    stage.add(this.mesh, 8);
  }

  /** Once a frame, after the camera has moved. */
  update(dt: number, wet: number, sheltered: boolean) {
    const cam = this.stage.camera,
      d = this.drift.value as THREE.Vector3,
      jump = cam.position.distanceTo(this.was);
    if (dt > 0) {
      if (this.ready && jump < 140 * dt + 0.5)
        d.lerp(new THREE.Vector3().subVectors(cam.position, this.was).divideScalar(dt), Math.min(1, dt * 14));
      else d.set(0, 0, 0);
      this.was.copy(cam.position);
      this.ready = true;
    }
    this.eye.value.copy(cam.position);
    cam.getWorldDirection(this.lead.value).multiplyScalar(11);
    this.heavy.value = wet;
    this.roof.value += ((sheltered ? 1 : 0) - this.roof.value) * Math.min(1, dt * 9);
    this.mesh.visible = wet > 0.02;
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
