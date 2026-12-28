import React, { useLayoutEffect, useRef, useState } from 'react';
import { AbsoluteFill, cancelRender, continueRender, delayRender, useCurrentFrame } from 'remotion';

import { ROW_BOX } from '../core/rows.mjs';
import { Diagram } from './Group.jsx';
import { Rows } from './Rows.jsx';

const HEADLINE_SIZES = [[20, 128], [40, 100], [60, 80], [Infinity, 52]];
const BODY_SIZES = [[60, 44], [120, 38], [Infinity, 32]];
const GROUP_HEADLINE_MAX = 72;
const GROUP_DIAGRAM_MIN_HEIGHT = 240;
const sizeFor = (sizes, text) => sizes.find(([length]) => text.length <= length)[1];

/** Fails the render when the children do not fit: nothing is ever clipped or shrunk silently. */
export function Fit({ name, style, children }) {
  const outer = useRef(null);
  const inner = useRef(null);
  const [handle] = useState(() => delayRender(`fit ${name}`));
  useLayoutEffect(() => {
    let pending;
    // The page can still be unsized when effects run; measure once the box has a width.
    const measure = () => {
      const { clientHeight, clientWidth } = outer.current;
      if (!clientWidth) {
        pending = requestAnimationFrame(measure);
        return;
      }
      if (inner.current.offsetHeight > clientHeight || inner.current.scrollWidth > clientWidth) {
        cancelRender(new Error(`the ${name} text overflows its box`));
      }
      continueRender(handle);
    };
    measure();
    return () => cancelAnimationFrame(pending);
  });
  return (
    <div ref={outer} style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', minHeight: 0, ...style }}>
      <div ref={inner}>{children}</div>
    </div>
  );
}

function Caption({ caption, tokens }) {
  if (!caption) return null;
  const words = caption.text.split(' ');
  const tail = Math.min(2, words.length - 1);
  return (
    <div style={{ background: '#000', borderRadius: 28, padding: '18px 30px', color: tokens.textPrimary, fontSize: 42, fontWeight: 700, lineHeight: 1.25, textAlign: 'center' }}>
      {words.slice(0, words.length - tail).join(' ')} <span style={{ color: tokens.accentGreen }}>{words.slice(words.length - tail).join(' ')}</span>
    </div>
  );
}

export function Scene({ scene, theme, chip, example }) {
  const frame = useCurrentFrame();
  const { tokens, wordmark } = theme;
  const group = scene.type === 'group';
  const headline = sizeFor(HEADLINE_SIZES, scene.headline);
  const caption = scene.captions.find((item) => frame >= item.startFrame && frame < item.startFrame + item.frames);
  return (
    <AbsoluteFill style={{ padding: scene.diagram ? '270px 88px 420px' : '270px 88px 672px', gap: 24, textAlign: 'center', boxSizing: 'border-box' }}>
      <Fit name="chip" style={{ height: 56, flexShrink: 0 }}>
        {chip ? (
          <span style={{ display: 'inline-block', verticalAlign: 'top', lineHeight: '32px', padding: '10px 22px', borderRadius: tokens.radiusFull, background: 'rgba(255,255,255,.10)', border: '2px solid rgba(255,255,255,.28)', color: tokens.textPrimary, fontSize: 28, fontWeight: 700 }}>
            {chip}
          </span>
        ) : null}
      </Fit>
      <Fit name={`${scene.role} frame`} style={{ flex: group && !scene.diagram ? '0 1 auto' : 1 }}>
        <div style={{ color: tokens.textPrimary, fontSize: group ? Math.min(headline, GROUP_HEADLINE_MAX) : headline, fontWeight: 800, lineHeight: 1.06, letterSpacing: '-.02em' }}>
          {scene.headline}
        </div>
        {scene.body ? (
          <div style={{ marginTop: 32, color: tokens.textSecondary, fontSize: sizeFor(BODY_SIZES, scene.body), fontWeight: 500, lineHeight: 1.3 }}>
            {scene.body}
          </div>
        ) : null}
      </Fit>
      {scene.diagram ? (
        <div style={{ height: ROW_BOX.height, flexShrink: 0 }}>
          <Rows step={scene.diagram} frames={scene.frames} example={example} tokens={tokens} />
        </div>
      ) : group ? (
        // The text takes the room it needs; the diagram shrinks into what is left.
        <div style={{ flex: '1 1 0', minHeight: GROUP_DIAGRAM_MIN_HEIGHT }}>
          <Diagram role={scene.role} frames={scene.frames} tokens={tokens} />
        </div>
      ) : null}
      <Fit name="caption" style={{ height: 150, flexShrink: 0 }}>
        <Caption key={caption?.startFrame ?? 'none'} caption={caption} tokens={tokens} />
      </Fit>
      <Fit name="wordmark" style={{ height: 44, flexShrink: 0, color: tokens.accentGreen, fontSize: 34, fontWeight: 800, lineHeight: '44px' }}>
        {wordmark}
      </Fit>
    </AbsoluteFill>
  );
}
