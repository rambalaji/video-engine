/** The brand's logo: the start card, a short brand beat, the corner mark on every scene, and the closing card. */
import React from 'react';
import { AbsoluteFill, Easing, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';

import { Fit } from './Card.jsx';

export const LOGO_FILE = 'logo/card.png';
export const WORDMARK_FILE = 'logo/wordmark.png';
// The corner box sits inside the scene's top padding, so it covers no text.
const CORNER = { right: 88, top: 150, width: 240, height: 88 };
// The start card's logo, centred, and how long each part of the card takes (frames at 30 fps).
const START_LOGO_HEIGHT = 300;
const START_LOGO_CENTRE_Y = 760;
const LOGO_IN = 6;
const NAME_IN = 18;
const HAND_OVER = [66, 87];
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' };

export function CornerLogo() {
  return <Img src={staticFile(LOGO_FILE)} style={{ position: 'absolute', ...CORNER, objectFit: 'contain', objectPosition: 'right center' }} />;
}

/** The name: the brand's wordmark art when the storyboard gives one, otherwise its text. */
function Name({ cards, tokens, wordmark, height, fontSize }) {
  if (cards.wordmark) {
    return <Img src={staticFile(WORDMARK_FILE)} style={{ alignSelf: 'center', height, maxWidth: 820, objectFit: 'contain' }} />;
  }
  return (
    <Fit name="wordmark" style={{ height, flexShrink: 0, color: tokens.accentGreen, fontSize, fontWeight: 800, lineHeight: 1.1, textAlign: 'center' }}>
      {wordmark}
    </Fit>
  );
}

/**
 * The logo fades and scales in with the name rising under it, then the logo shrinks into the corner, ending
 * exactly where CornerLogo draws it, while the name fades out.
 */
export function StartCard({ theme, cards, aspect }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const logoIn = spring({ frame: frame - LOGO_IN, fps, config: { damping: 14, stiffness: 110 } });
  const nameIn = spring({ frame: frame - NAME_IN, fps, config: { damping: 18, stiffness: 120 } });
  const move = interpolate(frame, HAND_OVER, [0, 1], { ...clamp, easing: Easing.bezier(0.65, 0, 0.35, 1) });
  const height = interpolate(move, [0, 1], [START_LOGO_HEIGHT, CORNER.height]);
  const width = height * aspect;
  const endCentreX = 1080 - CORNER.right - (CORNER.height * aspect) / 2;
  const centreX = interpolate(move, [0, 1], [540, endCentreX]);
  const centreY = interpolate(move, [0, 1], [START_LOGO_CENTRE_Y, CORNER.top + CORNER.height / 2]);
  const scale = interpolate(logoIn, [0, 1], [0.6, 1]);
  return (
    <AbsoluteFill>
      <Img src={staticFile(LOGO_FILE)} style={{ position: 'absolute', left: centreX - width / 2, top: centreY - height / 2, width, height, opacity: Math.min(1, logoIn * 1.4), transform: `scale(${move > 0 ? 1 : scale})` }} />
      <div style={{ position: 'absolute', left: 88, right: 88, top: 1000, display: 'flex', flexDirection: 'column', opacity: nameIn * (1 - move), transform: `translateY(${interpolate(nameIn, [0, 1], [40, 0])}px)` }}>
        <Name cards={cards} tokens={theme.tokens} wordmark={theme.wordmark} height={180} fontSize={120} />
      </div>
    </AbsoluteFill>
  );
}

/** A short silent beat between scenes: the name returns under the corner logo. */
export function BrandBeat({ theme, cards, frames }) {
  const frame = useCurrentFrame();
  const shown = interpolate(frame, [0, 8, frames - 8, frames], [0, 1, 1, 0], clamp);
  return (
    <AbsoluteFill style={{ justifyContent: 'center', opacity: shown, transform: `scale(${interpolate(shown, [0, 1], [0.96, 1])})` }}>
      <div style={{ display: 'flex', flexDirection: 'column', padding: '0 88px' }}>
        <Name cards={cards} tokens={theme.tokens} wordmark={theme.wordmark} height={180} fontSize={120} />
      </div>
    </AbsoluteFill>
  );
}

export function EndCard({ theme, cards }) {
  const frame = useCurrentFrame();
  const { tokens, wordmark } = theme;
  const shown = interpolate(frame, [0, 10], [0, 1], clamp);
  return (
    <AbsoluteFill style={{ padding: '270px 88px 420px', gap: 32, justifyContent: 'center', alignItems: 'stretch', textAlign: 'center', boxSizing: 'border-box', opacity: shown }}>
      <Img src={staticFile(LOGO_FILE)} style={{ alignSelf: 'center', width: 600, maxHeight: 420, objectFit: 'contain' }} />
      <Name cards={cards} tokens={tokens} wordmark={wordmark} height={130} fontSize={96} />
      <Fit name="end line" style={{ height: 220, flexShrink: 0, color: tokens.textPrimary, fontSize: 60, fontWeight: 700, lineHeight: 1.25 }}>
        {cards.endLine}
      </Fit>
    </AbsoluteFill>
  );
}
