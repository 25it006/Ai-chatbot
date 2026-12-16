import React from 'react';

interface VoiceWaveformProps {
  /** Number of bars to render (default: 5) */
  bars?: number;
  /** Height in pixels of the tallest bar (default: 24) */
  maxHeight?: number;
  /** Bar width in pixels (default: 3) */
  barWidth?: number;
  /** Gap between bars in pixels (default: 2) */
  gap?: number;
  className?: string;
}

/**
 * Animated waveform using CSS-only wave-bar keyframes defined in index.css.
 * Styled in the rose accent color from CSS variables.
 */
export const VoiceWaveform: React.FC<VoiceWaveformProps> = ({
  bars = 5,
  maxHeight = 22,
  barWidth = 3,
  gap = 2,
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center ${className}`}
      style={{ gap, height: maxHeight }}
      aria-hidden="true"
    >
      {Array.from({ length: bars }).map((_, i) => (
        <span
          key={i}
          className="wave-bar"
          style={{
            width: barWidth,
            height: maxHeight,
            animationDelay: `${(i * 0.11).toFixed(2)}s`,
          }}
        />
      ))}
    </span>
  );
};
