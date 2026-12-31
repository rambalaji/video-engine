/**
 * Explain scenes: one headline over an illustration that carries the idea. Every word drawn comes from the
 * storyboard's `document`; the engine adds shapes only. Motion is a pure function of the scene's frame.
 */
import React from 'react';
import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';

import { Fit } from './Card.jsx';

// Words stay between y 270 and 1248, clear of the platforms' overlays.
const TOP = 270;
const SIDE = 88;
const CHIP_HEIGHT = 56;
const HEADLINE_TOP = TOP + CHIP_HEIGHT + 28;
const HEADLINE_HEIGHT = 230;
const BOX_TOP = HEADLINE_TOP + HEADLINE_HEIGHT + 24;
// Words end at WORD_BOTTOM; shapes may reach ART_BOTTOM, above the platforms' bottom buttons.
const WORD_BOTTOM = 1248;
const ART_BOTTOM = 1580;
const BOX = { width: 1080 - 2 * SIDE, height: ART_BOTTOM - BOX_TOP };
const HEADLINE_SIZES = [[16, 104], [28, 92], [Infinity, 76]];

const PAPER = '#F8FAFC';
const PAPER_FADED = '#E6DCC0';
const INK = '#0F172A';
const BAR = '#CBD5E1';
const PHONE = { width: 430, height: 780 };
const RECEIPT = { width: 340, height: 530 };
// Receipt item bars: [left share, right share] of the line. No figures are drawn on items, so nothing adds up.
const LINES = [[0.62, 0.16], [0.48, 0.14], [0.7, 0.18], [0.4, 0.12], [0.56, 0.15]];

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' };
const ease = { ...clamp, easing: Easing.bezier(0.33, 0, 0.2, 1) };
const sizeFor = (sizes, text) => sizes.find(([length]) => text.length <= length)[1];

function useSpring(delay, config = { damping: 15, stiffness: 120 }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - delay, fps, config });
}

function zigzag(teeth) {
  const points = ['0% 0%', '100% 0%'];
  for (let i = teeth; i >= 0; i -= 1) {
    const x = (i / teeth) * 100;
    points.push(`${x}% ${i % 2 ? 96 : 100}%`);
  }
  return `polygon(${points.join(', ')})`;
}

/** A paper receipt. Without `receipt` it is bars only: a stand-in that carries no words. */
export function Receipt({ receipt, fade = 0, tint = 0, scale = 1 }) {
  const { width, height } = RECEIPT;
  const paper = interpolateColor(PAPER, PAPER_FADED, fade);
  const ink = 1 - 0.7 * fade;
  return (
    <div style={{ width, height, transform: `scale(${scale})`, background: paper, clipPath: zigzag(24), padding: '34px 30px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 22, boxShadow: '0 30px 60px rgba(0,0,0,.35)', position: 'relative' }}>
      {receipt ? (
        <Fit name="receipt title" style={{ height: 40, flexShrink: 0, textAlign: 'center', color: INK, opacity: ink, fontSize: 30, fontWeight: 800 }}>
          {receipt.title}
        </Fit>
      ) : (
        <div style={{ alignSelf: 'center', width: '55%', height: 26, borderRadius: 6, background: '#94A3B8', opacity: ink }} />
      )}
      <div style={{ borderTop: `3px dashed ${BAR}`, opacity: ink }} />
      {LINES.map(([left, right], index) => (
        <div key={index} style={{ display: 'flex', justifyContent: 'space-between', opacity: ink }}>
          <div style={{ width: `${left * 100}%`, height: 18, borderRadius: 5, background: BAR }} />
          <div style={{ width: `${right * 100}%`, height: 18, borderRadius: 5, background: BAR }} />
        </div>
      ))}
      <div style={{ borderTop: `3px dashed ${BAR}`, opacity: ink }} />
      {receipt?.totalValue ? (
        <div style={{ display: 'flex', justifyContent: 'space-between', color: INK, opacity: ink, fontSize: 30, fontWeight: 800 }}>
          <Fit name="receipt total label" style={{ height: 40, width: 120 }}>{receipt.totalLabel}</Fit>
          <Fit name="receipt total" style={{ height: 40, width: 120, textAlign: 'right' }}>{receipt.totalValue}</Fit>
        </div>
      ) : (
        <div style={{ display: 'flex', justifyContent: 'space-between', opacity: ink }}>
          <div style={{ width: '30%', height: 24, borderRadius: 6, background: '#94A3B8' }} />
          <div style={{ width: '22%', height: 24, borderRadius: 6, background: '#94A3B8' }} />
        </div>
      )}
      {tint > 0 ? <div style={{ position: 'absolute', inset: 0, background: `rgba(61, 220, 151, ${0.16 * tint})` }} /> : null}
    </div>
  );
}

function interpolateColor(from, to, amount) {
  const parse = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  const [a, b] = [parse(from), parse(to)];
  return `rgb(${a.map((value, i) => Math.round(value + (b[i] - value) * amount)).join(', ')})`;
}

function Phone({ tokens, children, brackets = 0 }) {
  const corner = (rotate) => ({ position: 'absolute', width: 54, height: 54, borderTop: `6px solid ${tokens.accentGreen}`, borderLeft: `6px solid ${tokens.accentGreen}`, borderTopLeftRadius: 14, transform: `rotate(${rotate}deg)`, opacity: brackets });
  return (
    <div style={{ width: PHONE.width, height: PHONE.height, borderRadius: 56, background: '#0B1324', border: '10px solid #1E293B', boxShadow: `0 40px 80px rgba(0,0,0,.5), 0 0 0 2px rgba(255,255,255,.06)`, position: 'relative', overflow: 'hidden', boxSizing: 'border-box' }}>
      <div style={{ position: 'absolute', top: 16, left: '50%', width: 110, height: 28, marginLeft: -55, borderRadius: 14, background: '#1E293B', zIndex: 2 }} />
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{children}</div>
      <div style={{ ...corner(0), left: 22, top: 70 }} />
      <div style={{ ...corner(90), right: 22, top: 70 }} />
      <div style={{ ...corner(270), left: 22, bottom: 40 }} />
      <div style={{ ...corner(180), right: 22, bottom: 40 }} />
    </div>
  );
}

const centred = (x, y) => ({ position: 'absolute', left: BOX.width / 2 + x, top: BOX.height / 2 + y, transform: 'translate(-50%, -50%)' });

// Where the five stand-in receipts land, and which two are swept away: [x, y, degrees].
const PILE = [[-200, 10, -14], [180, -60, 11], [-20, 90, -4], [230, 130, 16], [-150, -110, 7]];
const LOST = { 1: 1, 3: -1 };

function PileIllustration({ frames }) {
  const frame = useCurrentFrame();
  const fade = interpolate(frame, [frames * 0.4, frames * 0.7], [0, 1], ease);
  return (
    <>
      {PILE.map(([x, y, degrees], index) => {
        const drop = useSpring(index * 6, { damping: 13, stiffness: 110 });
        const lost = LOST[index] ? interpolate(frame, [frames * 0.55, frames * 0.85], [0, 1], ease) : 0;
        const dx = x + (LOST[index] ?? 0) * lost * 900;
        const dy = interpolate(drop, [0, 1], [-1300, y]);
        return (
          <div key={index} style={{ ...centred(dx, dy), transform: `translate(-50%, -50%) rotate(${degrees + (LOST[index] ?? 0) * lost * 40}deg)`, opacity: 1 - lost }}>
            <Receipt fade={fade} scale={1.05} />
          </div>
        );
      })}
    </>
  );
}

function CaptureIllustration({ frames, document, tokens }) {
  const frame = useCurrentFrame();
  const rise = useSpring(8, { damping: 16, stiffness: 90 });
  const brackets = interpolate(frame, [frames * 0.55, frames * 0.7], [0, 1], clamp);
  const receiptScale = interpolate(rise, [0, 1], [1.15, 0.92]);
  return (
    <>
      <div style={{ ...centred(0, interpolate(rise, [0, 1], [900, 0])) }}>
        <Phone tokens={tokens} brackets={brackets} />
      </div>
      <div style={{ ...centred(0, 10) }}>
        <Receipt receipt={document.receipt} scale={receiptScale} />
      </div>
    </>
  );
}

const FIELD_HEIGHT = 136;
const FIELD_PITCH = 160;
const FIELDS_TOP = 40;
const FIELDS_CENTRE = FIELDS_TOP + (2 * FIELD_PITCH + FIELD_HEIGHT) / 2;

function ScanIllustration({ frames, document, tokens }) {
  const frame = useCurrentFrame();
  const sweep = interpolate(frame, [6, frames * 0.42], [0, 1], ease);
  const move = interpolate(frame, [frames * 0.45, frames * 0.6], [0, 1], ease);
  const scanned = frame > frames * 0.42;
  return (
    <>
      <div style={{ ...centred(interpolate(move, [0, 1], [0, -262]), interpolate(move, [0, 1], [0, FIELDS_CENTRE - BOX.height / 2])), transform: `translate(-50%, -50%) scale(${interpolate(move, [0, 1], [1, 0.72])})` }}>
        <Phone tokens={tokens} brackets={1}>
          <div style={{ position: 'relative', marginTop: 10 }}>
            <Receipt receipt={document.receipt} scale={0.92} tint={scanned ? 1 : 0} />
            {!scanned ? (
              <div style={{ position: 'absolute', left: -10, right: -10, top: `${4 + sweep * 92}%`, height: 6, borderRadius: 3, background: tokens.accentGreen, boxShadow: `0 0 28px 8px ${tokens.accentGreen}` }} />
            ) : null}
          </div>
        </Phone>
      </div>
      {document.fields.map((field, index) => {
        const enter = useSpring(Math.round(frames * 0.58) + index * 9);
        const top = FIELDS_TOP + index * FIELD_PITCH;
        return (
          <div key={index} style={{ position: 'absolute', left: 404 + interpolate(enter, [0, 1], [80, 0]), top, width: 500, height: FIELD_HEIGHT, opacity: enter, borderRadius: 28, background: 'rgba(255,255,255,.07)', border: '2px solid rgba(255,255,255,.16)', padding: '18px 28px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            <Fit name={`field ${index + 1} label`} style={{ height: 36, color: tokens.textSecondary, fontSize: 28, fontWeight: 600 }}>{field.label}</Fit>
            <Fit name={`field ${index + 1} value`} style={{ height: 56, color: index === document.fields.length - 1 ? tokens.accentGreen : tokens.textPrimary, fontSize: 44, fontWeight: 800 }}>{field.value}</Fit>
          </div>
        );
      })}
    </>
  );
}

const ROW_HEIGHT = 128;

function ListIllustration({ document, tokens }) {
  const frame = useCurrentFrame();
  const panel = useSpring(0, { damping: 20, stiffness: 120 });
  const drop = useSpring(14, { damping: 14, stiffness: 100 });
  const glow = interpolate(frame, [14, 40, 80], [0, 1, 0.45], clamp);
  const { rows, title } = document.list;
  return (
    <div style={{ position: 'absolute', left: 0, top: 40, width: BOX.width, opacity: panel, transform: `translateY(${interpolate(panel, [0, 1], [40, 0])}px)`, borderRadius: 40, background: 'rgba(255,255,255,.05)', border: '2px solid rgba(255,255,255,.12)', padding: 36, boxSizing: 'border-box' }}>
      <Fit name="list title" style={{ height: 60, color: tokens.textPrimary, fontSize: 44, fontWeight: 800 }}>{title}</Fit>
      {/* Clipped, so the new row slides in from under the title instead of across it. */}
      <div style={{ position: 'relative', height: rows.length * ROW_HEIGHT, marginTop: 20, overflow: 'hidden' }}>
        {rows.map((row, index) => {
          const fresh = index === 0;
          const top = fresh ? interpolate(drop, [0, 1], [-ROW_HEIGHT, 0]) : (index - 1 + drop) * ROW_HEIGHT;
          return (
            <div key={index} style={{ position: 'absolute', left: 0, right: 0, top, height: ROW_HEIGHT - 18, opacity: fresh ? drop : 1, borderRadius: 24, background: fresh ? 'rgba(61,220,151,.10)' : 'rgba(255,255,255,.04)', border: `2px solid ${fresh ? tokens.accentGreen : 'rgba(255,255,255,.10)'}`, boxShadow: fresh ? `0 0 ${40 * glow}px ${tokens.ambientGreen}` : 'none', display: 'flex', alignItems: 'center', gap: 24, padding: '0 28px', boxSizing: 'border-box' }}>
              <div style={{ width: 40, height: 52, flexShrink: 0, background: PAPER, clipPath: zigzag(6), opacity: 0.9 }} />
              <Fit name={`list row ${index + 1}`} style={{ flex: 1, height: 50, color: tokens.textPrimary, fontSize: 42, fontWeight: 700 }}>{row.name}</Fit>
              <Fit name={`list tag ${index + 1}`} style={{ height: 50, flexShrink: 0 }}>
                <span style={{ display: 'inline-block', padding: '6px 22px', borderRadius: tokens.radiusFull, background: fresh ? tokens.accentGreen : 'rgba(255,255,255,.10)', color: fresh ? INK : tokens.textSecondary, fontSize: 28, fontWeight: 700, lineHeight: '36px' }}>{row.tag}</span>
              </Fit>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const ILLUSTRATION = { pile: PileIllustration, capture: CaptureIllustration, scan: ScanIllustration, list: ListIllustration };

export function ExplainScene({ scene, theme, chip, document }) {
  const enter = useSpring(0, { damping: 18, stiffness: 140 });
  const { tokens } = theme;
  const Illustration = ILLUSTRATION[scene.illustration];
  return (
    <AbsoluteFill>
      {chip ? (
        <div style={{ position: 'absolute', left: SIDE, top: TOP, height: CHIP_HEIGHT, display: 'flex', alignItems: 'center' }}>
          <span style={{ padding: '10px 22px', borderRadius: tokens.radiusFull, background: 'rgba(255,255,255,.10)', border: '2px solid rgba(255,255,255,.28)', color: tokens.textPrimary, fontSize: 28, fontWeight: 700, lineHeight: '32px' }}>
            {chip}
          </span>
        </div>
      ) : null}
      <Fit name={`${scene.role} headline`} style={{ position: 'absolute', left: SIDE, right: SIDE, top: HEADLINE_TOP, height: HEADLINE_HEIGHT, justifyContent: 'flex-start' }}>
        <div style={{ opacity: enter, transform: `translateY(${interpolate(enter, [0, 1], [36, 0])}px)`, color: tokens.textPrimary, fontSize: sizeFor(HEADLINE_SIZES, scene.headline), fontWeight: 800, lineHeight: 1.04, letterSpacing: '-.02em' }}>
          {scene.headline}
        </div>
      </Fit>
      <div style={{ position: 'absolute', left: SIDE, top: BOX_TOP, width: BOX.width, height: BOX.height }}>
        <Illustration frames={scene.frames} document={document} tokens={tokens} />
      </div>
    </AbsoluteFill>
  );
}
