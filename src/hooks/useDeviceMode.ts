import { useCallback, useEffect, useState } from 'react';

export type LayoutPreference = 'AUTO' | 'MOBILE' | 'DESKTOP';

const LAYOUT_PREF_KEY = 'ajossa_layout_mode_v1';

function loadLayoutPreference(): LayoutPreference {
  try {
    const raw = window.localStorage.getItem(LAYOUT_PREF_KEY);
    if (raw === 'MOBILE' || raw === 'DESKTOP' || raw === 'AUTO') return raw;
  } catch {
    // Ignore storage errors
  }
  return 'AUTO';
}

export interface DeviceCapabilities {
  isTouchDevice: boolean;
  detectedMobile: boolean;
  isLandscapePhone: boolean;
  viewportWidth: number;
  viewportHeight: number;
}

function measureDevice(): DeviceCapabilities {
  if (typeof window === 'undefined') {
    return {
      isTouchDevice: false,
      detectedMobile: false,
      isLandscapePhone: false,
      viewportWidth: 1280,
      viewportHeight: 800,
    };
  }

  const w = window.innerWidth;
  const h = window.innerHeight;
  const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const noHover = window.matchMedia?.('(hover: none)').matches ?? false;
  const hasTouchPoints = (navigator.maxTouchPoints ?? 0) > 0;
  const isTouchDevice = coarsePointer || (hasTouchPoints && noHover);

  // Puhelin pystyasennossa (< 768px) tai vaaka-asennossa (korkeus <= 520px ja leveys <= 960px)
  const isNarrowPhone = w < 768;
  const isLandscapePhone = h <= 520 && w <= 960;
  // Kosketuslaite enintään 1024px leveydellä (puhelimet ja kompaktit tabletit)
  const isCompactTouch = isTouchDevice && w <= 1024;

  const detectedMobile = isNarrowPhone || isLandscapePhone || isCompactTouch;

  return {
    isTouchDevice,
    detectedMobile,
    isLandscapePhone,
    viewportWidth: w,
    viewportHeight: h,
  };
}

export function useDeviceMode() {
  const [caps, setCaps] = useState<DeviceCapabilities>(measureDevice);
  const [layoutPreference, setLayoutPreferenceState] = useState<LayoutPreference>(loadLayoutPreference);

  useEffect(() => {
    const update = () => setCaps(measureDevice());
    update();

    const mqCoarse = window.matchMedia?.('(pointer: coarse)');
    const mqNarrow = window.matchMedia?.('(max-width: 767px)');

    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    mqCoarse?.addEventListener?.('change', update);
    mqNarrow?.addEventListener?.('change', update);

    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      mqCoarse?.removeEventListener?.('change', update);
      mqNarrow?.removeEventListener?.('change', update);
    };
  }, []);

  const setLayoutPreference = useCallback((next: LayoutPreference) => {
    setLayoutPreferenceState(next);
    try {
      window.localStorage.setItem(LAYOUT_PREF_KEY, next);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const isMobileLayout =
    layoutPreference === 'MOBILE'
      ? true
      : layoutPreference === 'DESKTOP'
      ? false
      : caps.detectedMobile;

  return {
    ...caps,
    layoutPreference,
    setLayoutPreference,
    isMobileLayout,
  };
}
