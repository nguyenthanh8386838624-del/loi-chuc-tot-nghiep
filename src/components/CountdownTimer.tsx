import { useEffect, useState } from 'react';

interface CountdownTimerProps {
  startIso: string;
  endIso: string;
}

interface TimeParts {
  status: 'upcoming' | 'ongoing' | 'finished';
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

function computeParts(startIso: string, endIso: string): TimeParts {
  const now = Date.now();
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();

  if (now >= end) {
    return { status: 'finished', days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  if (now >= start) {
    return { status: 'ongoing', days: 0, hours: 0, minutes: 0, seconds: 0 };
  }

  const diff = Math.max(0, start - now);
  return {
    status: 'upcoming',
    days: Math.floor(diff / 86_400_000),
    hours: Math.floor((diff % 86_400_000) / 3_600_000),
    minutes: Math.floor((diff % 3_600_000) / 60_000),
    seconds: Math.floor((diff % 60_000) / 1000),
  };
}

export function CountdownTimer({ startIso, endIso }: CountdownTimerProps) {
  const [parts, setParts] = useState<TimeParts>(() => computeParts(startIso, endIso));

  useEffect(() => {
    setParts(computeParts(startIso, endIso));
    const timer = window.setInterval(() => {
      setParts(computeParts(startIso, endIso));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [startIso, endIso]);

  if (parts.status === 'ongoing') {
    return (
      <div className="border-y border-[#D4B478]/25 py-5 text-center">
        <p className="font-editorial text-2xl font-medium text-[#D4B478]">
          Lễ tốt nghiệp đang diễn ra — Hẹn gặp bạn tại Đại học Nông Lâm TP.HCM!
        </p>
      </div>
    );
  }

  if (parts.status === 'finished') {
    return (
      <div className="border-y border-[#D4B478]/25 py-5 text-center">
        <p className="font-editorial text-2xl font-medium text-[#D4B478]">
          Lễ tốt nghiệp 04/12/2026 đã khép lại trọn vẹn — Cảm ơn bạn đã đồng hành!
        </p>
      </div>
    );
  }

  const units = [
    { label: 'Ngày', value: parts.days },
    { label: 'Giờ', value: parts.hours },
    { label: 'Phút', value: parts.minutes },
    { label: 'Giây', value: parts.seconds },
  ];

  return (
    <div className="border-y border-[#D4B478]/25 py-6">
      <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
        <div>
          <p className="text-xs font-medium tracking-[0.18em] text-[#D4B478] uppercase">
            Đếm ngược đến giờ lễ
          </p>
          <p className="mt-1 text-sm text-[#FFF8ED]/75">
            Thứ Sáu, ngày 04 tháng 12 năm 2026 · 11h30 – 13h00
          </p>
        </div>
        <div className="flex items-center gap-4 sm:gap-6" aria-live="polite">
          {units.map((u) => (
            <div key={u.label} className="min-w-[52px] text-center">
              <div className="font-mono text-2xl font-semibold text-[#FFF8ED] tabular-nums sm:text-3xl">
                {String(u.value).padStart(2, '0')}
              </div>
              <div className="mt-0.5 text-[11px] tracking-wider text-[#D4B478]/85 uppercase">
                {u.label}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
