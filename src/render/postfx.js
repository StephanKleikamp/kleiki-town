// SPDX-License-Identifier: GPL-3.0-or-later
// Grafik-Effekte, nur auf Wunsch (Einstellungen). stage.js lädt diese Datei erst
// dann. Weiche Schatten: N8AO. Der Rest: pmndrs/postprocessing.
import { N8AOPostPass } from 'n8ao';
import { BloomEffect, EffectComposer, EffectPass, RenderPass, SMAAEffect, TiltShiftEffect } from 'postprocessing';
import { HalfFloatType, Vector2 } from 'three';

const GLOW = 0.75; // Stärke des Leuchtens in tiefer Nacht

/**
 * @param {{shadows: boolean, miniature: boolean, glow: boolean}} wanted
 */
export function createPostFx(renderer, scene, camera, wanted) {
  const composer = new EffectComposer(renderer, { frameBufferType: HalfFloatType });
  composer.addPass(new RenderPass(scene, camera));

  if (wanted.shadows) {
    // Weiche Schatten in Ecken und zwischen den Häusern (Umgebungsverdeckung).
    const size = renderer.getDrawingBufferSize(new Vector2());
    const ao = new N8AOPostPass(scene, camera, size.x, size.y);
    ao.setQualityMode('Low');
    Object.assign(ao.configuration, {
      aoRadius: 0.9, // in Feldern
      distanceFalloff: 1,
      intensity: 3.2,
      halfRes: true,
      transparencyAware: false, // durchsichtig ist hier nur der Rauch
      gammaCorrection: false, // macht der letzte Durchgang
    });
    composer.addPass(ao);
  }

  const effects = [];
  let bloom = null;
  if (wanted.glow) {
    bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 0.62, luminanceSmoothing: 0.15, radius: 0.45, intensity: 0 });
    effects.push(bloom);
  }
  if (wanted.miniature) effects.push(new TiltShiftEffect({ focusArea: 0.68, feather: 0.28, kernelSize: 1 }));
  effects.push(new SMAAEffect()); // glättet die Kanten, die sonst der Browser glättet
  composer.addPass(new EffectPass(camera, ...effects));

  return {
    setSize: (width, height) => composer.setSize(width, height, false),
    /** @param {number} night  0 = Tag, 1 = Nacht. Am Tag leuchtet nichts. */
    render(night) {
      if (bloom) bloom.intensity = night * GLOW;
      composer.render();
    },
    dispose: () => composer.dispose(),
  };
}
