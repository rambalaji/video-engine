/** Nine bill rows that drop into a pile, pull together by group, and take a tag. */
import React from 'react';
import { Easing, interpolate, useCurrentFrame } from 'remotion';

import {
  BADGE_HEIGHT, GROUP_BLOCK, HEADER_HEIGHT, HEADER_INSET, ROW_BOX, ROW_HEIGHT, ROW_SHARE, headerOpacity, rowLayout,
} from '../core/rows.mjs';
import { Fit } from './Card.jsx';

const MOVE_FRAMES = 60;
const MOVE_SHARE = 0.6;
const PILE_TILT = [-5, 3, -2, 6, -4, 2, 5, -6, 1];
const ROW_WIDTH = ROW_BOX.width * ROW_SHARE;
const ACCENTS = ['accentGreen', 'accentBlue', 'accentYellow'];
const cell = { height: ROW_HEIGHT - 6, lineHeight: `${ROW_HEIGHT - 6}px`, fontSize: 36, fontWeight: 700, whiteSpace: 'normal' };

export function Rows({ step, frames, example, tokens }) {
  const frame = useCurrentFrame();
  const progress = interpolate(frame, [0, Math.min(MOVE_FRAMES, frames * MOVE_SHARE)], [0, 1], {
    easing: Easing.inOut(Easing.cubic), extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
  });
  const tagged = step === 'tags';
  const grouped = tagged || step === 'groups';
  const tilt = { pile: progress, sort: 1 - progress, groups: 0, tags: 0 }[step];

  return (
    <div style={{ position: 'relative', width: ROW_BOX.width, height: ROW_BOX.height, textAlign: 'left', color: tokens.textPrimary }}>
      {grouped ? (
        <Fit name="badge" style={{ position: 'absolute', top: 0, right: (ROW_BOX.width - ROW_WIDTH) / 2, width: 300, height: BADGE_HEIGHT - 8, textAlign: 'right', opacity: tagged ? progress : 0 }}>
          <span style={{ display: 'inline-block', padding: '0 20px', lineHeight: '44px', fontSize: 30, fontWeight: 800, borderRadius: tokens.radiusFull, border: `2px solid ${tokens.accentYellow}`, color: tokens.accentYellow }}>
            {example.badge}
          </span>
        </Fit>
      ) : null}
      {grouped ? example.groups.map((group, i) => (
        <div key={i} style={{ position: 'absolute', left: (ROW_BOX.width - ROW_WIDTH) / 2, top: BADGE_HEIGHT + i * GROUP_BLOCK, width: ROW_WIDTH, display: 'flex', justifyContent: 'space-between', opacity: headerOpacity(step, progress, i, ROW_BOX) }}>
          <Fit name="label" style={{ width: 480, height: HEADER_HEIGHT - HEADER_INSET, fontSize: 40, fontWeight: 800, lineHeight: `${HEADER_HEIGHT - HEADER_INSET}px`, color: tokens[ACCENTS[i]] }}>
            {group.label}
          </Fit>
          <Fit name="count" style={{ width: 260, height: HEADER_HEIGHT - HEADER_INSET, fontSize: 32, fontWeight: 600, lineHeight: `${HEADER_HEIGHT - HEADER_INSET}px`, textAlign: 'right', color: tokens.textSecondary }}>
            {group.count}
          </Fit>
        </div>
      )) : null}
      {rowLayout(step, progress, ROW_BOX).map(({ group, index, x, y, opacity }, i) => {
        const { name, amount } = example.groups[group];
        const tag = tagged && index === 1 ? example.tags[group] : undefined;
        return (
          <div key={i} style={{ position: 'absolute', left: x, top: y, opacity, width: ROW_WIDTH, height: ROW_HEIGHT, boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 16, padding: '0 22px', borderRadius: 14, background: tokens.canvas, border: `3px solid ${tokens[ACCENTS[group]]}`, transform: `rotate(${PILE_TILT[i] * tilt}deg)` }}>
            <Fit name="name" style={{ ...cell, flex: 1, minWidth: 0 }}>{name}</Fit>
            {tag ? (
              <Fit name="tag" style={{ ...cell, width: 270, flexShrink: 0, textAlign: 'center', fontSize: 28, borderRadius: tokens.radiusFull, background: tokens.accentYellow, color: tokens.canvas, opacity: progress, transform: `translateY(${-24 * (1 - progress)}px)` }}>
                {tag}
              </Fit>
            ) : null}
            <Fit name="amount" style={{ ...cell, width: 170, flexShrink: 0, textAlign: 'right' }}>{amount}</Fit>
          </div>
        );
      })}
    </div>
  );
}
