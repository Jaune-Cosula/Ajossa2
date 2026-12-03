import React from 'react';
import { useI18n } from '../i18n';
import { formatClockTime } from '../sim/weather';

interface GpsPoint {
  x: number;
  y: number;
  timeSec: number;
  barkRate: number;
}

interface BarkTimelineProps {
  gpsTrack: readonly GpsPoint[];
  currentTimeSec: number;
  windowSec?: number;
}

const BUCKET_COUNT = 30;

export const BarkTimeline: React.FC<BarkTimelineProps> = ({
  gpsTrack,
  currentTimeSec,
  windowSec = 900, // 15 min
}) => {
  const { t } = useI18n();
  const startSec = Math.max(0, currentTimeSec - windowSec);
  const bucketDur = windowSec / BUCKET_COUNT;

  const buckets = new Array<number>(BUCKET_COUNT).fill(0);
  const bucketCounts = new Array<number>(BUCKET_COUNT).fill(0);

  for (const pt of gpsTrack) {
    if (pt.timeSec < startSec || pt.timeSec > currentTimeSec) continue;
    const idx = Math.min(
      BUCKET_COUNT - 1,
      Math.max(0, Math.floor((pt.timeSec - startSec) / bucketDur))
    );
    buckets[idx] += pt.barkRate;
    bucketCounts[idx]++;
  }

  const rates = buckets.map((sum, i) => (bucketCounts[i] > 0 ? sum / bucketCounts[i] : 0));
  const peakRate = Math.max(30, ...rates);

  return (
    <div className="mt-3 border-t border-[#ECEFE9] pt-2.5">
      <div className="flex items-baseline justify-between text-[11px] text-[#5A655E]">
        <span>{t.barkHistoryTitle}</span>
        <span className="font-mono tabular-nums text-[#434D46]">
          {t.peakLabel(Math.round(Math.max(0, ...rates)))}
        </span>
      </div>

      <div
        className="mt-1.5 flex h-10 items-end gap-[2px] rounded-md border border-[#ECEFE9] bg-[#FAFBF9] px-1.5 py-1"
        aria-label={t.barkTimelineAria}
      >
        {rates.map((rate, i) => {
          const heightPct = rate > 0 ? Math.max(14, Math.min(100, (rate / peakRate) * 100)) : 8;
          let barColor = 'bg-[#D4D9D2]';
          if (rate >= 18) {
            barColor = 'bg-[#DC2626]';
          } else if (rate >= 4) {
            barColor = 'bg-[#E11D48]';
          } else if (rate > 0.2) {
            barColor = 'bg-[#EA580C]';
          }
          return (
            <div
              key={i}
              title={t.barkHoverUnit(Math.round(rate))}
              style={{ height: `${heightPct}%` }}
              className={`flex-1 rounded-[1px] transition-all ${barColor}`}
            />
          );
        })}
      </div>

      <div className="mt-1 flex items-center justify-between font-mono text-[10px] tabular-nums text-[#7A847D]">
        <span>{formatClockTime(startSec)}</span>
        <span>{t.barkLegend}</span>
        <span>{formatClockTime(currentTimeSec)}</span>
      </div>
    </div>
  );
};
