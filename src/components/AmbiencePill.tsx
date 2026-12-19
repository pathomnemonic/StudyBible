import { usePlayer } from '../data/PlayerContext';

/**
 * A small floating pill that appears whenever ambience (chant/hymn) is playing
 * through the podcast player. Tapping it stops the player. This makes stopping
 * the music discoverable without scrolling back to the button that started it.
 */
export default function AmbiencePill() {
  const player = usePlayer();
  const isAmbience = !!player.current?.id?.startsWith('ambience-');
  if (!isAmbience) return null;
  return (
    <button
      className="ambience-pill"
      onClick={player.stop}
      aria-label="Stop music"
      title="Stop the seasonal music"
    >
      ■ Stop music
    </button>
  );
}
