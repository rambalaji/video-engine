/** The mascot, moved purely by frame number: bob, lean, squash, blink and mouth. */
import React from 'react';
import { Img, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';

import { MASCOT_LAYERS } from '../core/mascot-layers.mjs';
import { mascotShown } from '../core/rows.mjs';

const SIZE = 360;
const SPARKS = [[10, 40, 0], [330, 20, 2], [350, 210, 4]];

export function Mascot({ mascot, scenes, tokens }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { layers, motion, blink } = mascot;
  const seconds = frame / fps;
  const wave = Math.sin((seconds / motion.bob_seconds) * 2 * Math.PI);
  const scene = scenes.findLast((item) => frame >= item.startFrame) ?? scenes[0];
  // A diagram needs the lower third, where the mascot stands.
  if (!mascotShown(scene)) return null;
  const mouth = scene.mouth[frame - scene.startFrame] ?? 0;
  const blinking = seconds % blink.every_seconds >= blink.every_seconds - blink.seconds;
  const shown = { body: true, eyelids: blinking, [`mouth-${mouth}`]: true };
  // It stands left of the content, so a positive (clockwise) tilt leans toward it.
  const tilt = motion.tilt_degrees * (0.5 + 0.5 * Math.sin((seconds / (motion.bob_seconds * 2)) * 2 * Math.PI));
  const squash = motion.squash * Math.max(0, -wave);
  return (
    <div style={{ position: 'absolute', left: 88, top: 1270, width: SIZE, height: SIZE }}>
      <div style={{ position: 'absolute', left: SIZE * 0.2, top: SIZE - 24, width: SIZE * 0.6, height: 32, borderRadius: '50%', background: 'rgba(0,0,0,.35)', transform: `scale(${1 - 0.08 * wave})` }} />
      <div style={{ position: 'absolute', inset: 0, transformOrigin: '50% 100%', transform: `translateY(${-motion.bob_pixels * wave}px) rotate(${tilt}deg) scale(${1 + squash}, ${1 - squash})` }}>
        {MASCOT_LAYERS.map((name) => (
          <Img key={name} src={staticFile(layers[name])} style={{ position: 'absolute', inset: 0, width: SIZE, height: SIZE, objectFit: 'contain', opacity: shown[name] ? 1 : 0 }} />
        ))}
      </div>
      {SPARKS.map(([left, top, offset]) => (
        <div key={offset} style={{ position: 'absolute', left, top, width: 16, height: 16, background: tokens.accentYellow, transform: 'rotate(45deg)', opacity: Math.max(0, Math.sin(seconds * 2 + offset)) }} />
      ))}
    </div>
  );
}
