import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three/webgpu';
import { makeInk } from '../src/render/ink.ts';
import { Stage } from '../src/render/stage.ts';

test('High keeps full resolution and resolves only the picture used by Ink', () => {
  const stage = new Stage({ width: 1920, height: 1080 } as HTMLCanvasElement, true);
  stage.target = stage['sceneTarget']();
  const target = stage.target;
  stage.ink = makeInk(target.texture);
  stage.resize(1920, 1080, 1);
  assert.deepEqual([target.width, target.height, target.samples], [1920, 1080, 4]);
  assert.ok(target.depthBuffer);
  assert.ok(target.resolveColorBuffer);
  assert.equal(target.resolveDepthBuffer, false);
  assert.equal(target.storeMultisampledDepthBuffer, false);
  assert.equal(target.storeMultisampledColorBuffer, false);
});

// Exercise the real pass order without a browser. Only the draw itself needs a graphics context.
test('only the first share clears a scenery shadow map, and cuts replace it in one frame', () => {
  const stage = new Stage({ width: 64, height: 64 } as HTMLCanvasElement, true),
    r = stage.renderer,
    maps = [stage['depthTarget'](64), stage['depthTarget'](64)];
  stage['sunMaps'] = maps;
  stage['carMap'] = stage['depthTarget'](32);
  stage.target = stage['sceneTarget']();
  stage.ink = makeInk(stage.target.texture);
  const clears: boolean[] = [];
  r.render = () => {
    const target = r.getRenderTarget();
    if (target && maps.includes(target)) {
      assert.equal(target.textures.length, 0);
      assert.ok(target.depthTexture);
      clears.push(r.autoClear);
    } else assert.ok(r.autoClear, 'the next pass must clear normally');
  };
  r.clear = () => assert.fail('an explicit clear would resolve the empty frame');

  const focus = new THREE.Vector3(),
    ahead = new THREE.Vector3(1, 0, 0);
  const draw = () => stage.render(focus, ahead);
  draw();
  assert.equal(stage.stats.shadowDraws, 1);
  focus.x += 25;
  for (let i = 0; i < 5; i++) draw();
  assert.equal(stage.stats.shadowDraws, 1);
  draw();
  draw(); // standing still should reuse the completed map
  assert.equal(stage.stats.shadowDraws, 2);
  assert.deepEqual(clears, [true, true, false, false, false, false, false]);

  clears.length = 0;
  focus.x += 25;
  draw();
  draw();
  focus.x += 80;
  draw();
  assert.equal(stage.stats.shadowDraws, 3);
  assert.deepEqual(clears, [true, false, true]);
});
