/** The grouping diagram: files go in, charges drop out, charges gather into groups. Shapes only, no words. */
import React from 'react';
import { Easing, interpolate, useCurrentFrame } from 'remotion';

const PANEL = '#0E1A30';
const ORDER = [0, 1, 2, 1, 0, 2, 0, 2, 1];
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic) };
const at = (progress, start, length, from, to) => interpolate(progress, [start, start + length], [from, to], clamp);

function Flow({ progress, colors, tokens }) {
  return (
    <g>
      {[0, 327, 654].map((x, i) => (
        <rect key={x} x={x} y={40} width={250} height={340} rx={28} fill={PANEL} stroke={i === 1 ? tokens.accentGreen : 'rgba(255,255,255,.18)'} strokeWidth={4} />
      ))}
      {colors.map((color, i) => (
        <rect key={color} x={684} y={110 + i * 80} width={190} height={48} rx={24} fill={color} />
      ))}
      <path d="M250 210H327M577 210H654" stroke={tokens.textSecondary} strokeWidth={6} strokeDasharray="12 12" />
      <circle cx={at(progress, 0.1, 0.8, 125, 779)} cy={210} r={16} fill={tokens.accentYellow} />
    </g>
  );
}

function Charge({ x, y, color, tokens, opacity }) {
  return (
    <g transform={`translate(${x} ${y})`} opacity={opacity}>
      <rect width={270} height={76} rx={38} fill={PANEL} />
      <circle cx={40} cy={38} r={16} fill={color} />
      <rect x={76} y={30} width={160} height={16} rx={8} fill={tokens.textSecondary} />
    </g>
  );
}

function Drop({ progress, colors, tokens }) {
  return ORDER.map((group, i) => {
    const start = i * 0.07;
    const x = at(progress, start, 0.25, 317, i % 2 ? 462 : 172);
    const y = at(progress, start, 0.25, 0, 40 + i * 48);
    return <Charge key={i} x={x} y={y} color={colors[group]} tokens={tokens} opacity={at(progress, start, 0.08, 0, 1)} />;
  });
}

function Gather({ progress, colors, tokens }) {
  const filled = [0, 0, 0];
  return (
    <g>
      {colors.map((color, i) => (
        <g key={color}>
          <rect x={0} y={20 + i * 160} width={904} height={136} rx={28} fill={PANEL} />
          <rect x={40} y={76 + i * 160} width={260} height={24} rx={12} fill={color} />
        </g>
      ))}
      {ORDER.map((group, i) => {
        const slot = filled[group]++;
        const start = i * 0.07;
        const x = at(progress, start, 0.3, 452, 842 - slot * 62);
        const y = at(progress, start, 0.3, 448, 88 + group * 160);
        return <circle key={i} cx={x} cy={y} r={22} fill={colors[group]} opacity={at(progress, start, 0.05, 0, 1)} />;
      })}
    </g>
  );
}

const STAGES = { hook: Flow, ache: Drop, reveal: Gather, close: Gather };

export function Diagram({ role, frames, tokens }) {
  const frame = useCurrentFrame();
  const Stage = STAGES[role];
  const colors = [tokens.accentGreen, tokens.accentBlue, tokens.accentYellow];
  // The animation fills whatever length the scene has; the close scene shows the finished groups.
  const progress = role === 'close' ? 1 : frame / Math.max(1, frames - 1);
  return (
    <svg viewBox="0 0 904 500" style={{ width: '100%', height: '100%', display: 'block' }}>
      <Stage progress={progress} colors={colors} tokens={tokens} />
    </svg>
  );
}
