import React from 'react';
import { AbsoluteFill, Audio, Composition, registerRoot, Sequence, staticFile } from 'remotion';

import { Scene } from './Card.jsx';
import { CornerLogo, EndCard } from './EndCard.jsx';
import { Mascot } from './Mascot.jsx';

const Video = ({ plan, mascot, audio }) => {
  const end = plan.scenes.find((scene) => scene.type === 'end');
  return (
    <AbsoluteFill
      style={{
        fontFamily: 'system-ui, sans-serif',
        backgroundColor: plan.theme.tokens.canvas,
        backgroundImage: [
          `radial-gradient(circle 700px at 12% 8%, ${plan.theme.tokens.ambientGreen}, transparent)`,
          `radial-gradient(circle 700px at 92% 92%, ${plan.theme.tokens.ambientBlue}, transparent)`,
        ].join(', '),
      }}
    >
      {plan.scenes.map((scene, index) => (
        <Sequence key={index} from={scene.startFrame} durationInFrames={scene.frames}>
          {scene.type === 'end' ? (
            <EndCard scene={scene} theme={plan.theme} cards={plan.cards} />
          ) : (
            <>
              <Scene scene={scene} theme={plan.theme} chip={plan.chip} example={plan.example} />
              {plan.cards ? <CornerLogo /> : null}
            </>
          )}
          {audio[index] ? <Audio src={staticFile(audio[index])} /> : null}
        </Sequence>
      ))}
      {mascot ? (
        <Sequence durationInFrames={end?.startFrame}>
          <Mascot mascot={mascot} scenes={plan.scenes} tokens={plan.theme.tokens} />
        </Sequence>
      ) : null}
    </AbsoluteFill>
  );
};

const metadata = ({ props }) => ({
  durationInFrames: props.plan.scenes.reduce((total, scene) => total + scene.frames, 0),
  fps: props.plan.fps,
  width: props.plan.width,
  height: props.plan.height,
});

registerRoot(() => (
  <Composition id="video" component={Video} calculateMetadata={metadata} durationInFrames={1} fps={30} width={1} height={1} />
));
