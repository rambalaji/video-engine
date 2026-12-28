/** The brand's logo: large on the closing card, small in the corner of every other scene. */
import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';

import { Fit } from './Card.jsx';

export const LOGO_FILE = 'logo/card.png';
// The corner box sits inside the scene's top padding, so it covers no text.
const CORNER = { right: 88, top: 150, width: 240, height: 88 };

export function CornerLogo() {
  return <Img src={staticFile(LOGO_FILE)} style={{ position: 'absolute', ...CORNER, objectFit: 'contain', objectPosition: 'right center' }} />;
}

export function EndCard({ theme, cards }) {
  const { tokens, wordmark } = theme;
  return (
    <AbsoluteFill style={{ padding: '270px 88px 420px', gap: 32, justifyContent: 'center', alignItems: 'stretch', textAlign: 'center', boxSizing: 'border-box' }}>
      <Img src={staticFile(LOGO_FILE)} style={{ alignSelf: 'center', width: 600, maxHeight: 420, objectFit: 'contain' }} />
      <Fit name="wordmark" style={{ height: 130, flexShrink: 0, color: tokens.accentGreen, fontSize: 96, fontWeight: 800, lineHeight: 1.1 }}>
        {wordmark}
      </Fit>
      <Fit name="end line" style={{ height: 220, flexShrink: 0, color: tokens.textPrimary, fontSize: 60, fontWeight: 700, lineHeight: 1.25 }}>
        {cards.endLine}
      </Fit>
    </AbsoluteFill>
  );
}
