import { useEffect } from 'react';
import { startLiquidGlassLens } from './liquidGlassLens';

export function LiquidGlassLensLayer() {
  useEffect(() => startLiquidGlassLens(), []);
  return null;
}

export default LiquidGlassLensLayer;
