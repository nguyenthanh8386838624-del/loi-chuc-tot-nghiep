import { useState } from 'react';
import { motion } from 'motion/react';
import { MailOpen } from 'lucide-react';

interface Envelope3DProps {
  guestName?: string | null;
  onOpen: () => void;
}

export function Envelope3D({ guestName, onOpen }: Envelope3DProps) {
  const [opening, setOpening] = useState(false);

  const handleOpenClick = () => {
    if (opening) return;
    setOpening(true);
    window.setTimeout(() => {
      onOpen();
    }, 850);
  };

  return (
    <section className="mx-auto flex min-h-[calc(100vh-72px)] max-w-3xl flex-col items-center justify-center px-4 py-12">
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-lg text-center"
      >
        <p className="mb-3 text-xs font-medium tracking-[0.22em] text-[#D4B478] uppercase">
          Trường Đại học Nông Lâm TP.HCM · 04.12.2026
        </p>
        <h1 className="font-editorial text-balance text-3xl font-semibold text-[#FFF8ED] sm:text-5xl">
          Bạn có một lời mời đặc biệt
        </h1>
        {guestName && (
          <p className="mt-3 text-base text-[#FFF8ED]/85">
            Trân trọng kính mời <span className="font-semibold text-[#D4B478]">{guestName}</span>
          </p>
        )}

        {/* 3D Interactive Envelope */}
        <div className="envelope-scene relative mx-auto mt-10 mb-8 w-full max-w-[440px]">
          <div
            onClick={handleOpenClick}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleOpenClick();
              }
            }}
            aria-label="Mở phong bì thiệp mời tốt nghiệp"
            className="group relative mx-auto aspect-[16/11] w-full cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-8 focus-visible:outline-[#D4B478]"
          >
            {/* Envelope Back Body */}
            <div className="absolute inset-0 rounded-xl border border-[#D4B478]/45 bg-[#122A40] shadow-2xl" />

            {/* Inner Rising Ivory Invitation Card Preview */}
            <motion.div
              animate={opening ? { y: -64, opacity: 1 } : { y: 0, opacity: 0.95 }}
              transition={{ duration: 0.7, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
              className="absolute inset-x-4 top-3 bottom-3 flex flex-col items-center justify-center rounded-lg border border-[#D4B478]/50 bg-[#FFF8ED] px-5 py-4 text-[#081726]"
            >
              <img
                src="/assets/nlu-logo.png"
                alt="Logo Đại học Nông Lâm TP.HCM"
                className="h-12 w-12 object-contain"
              />
              <p className="mt-2 font-editorial text-xl font-semibold tracking-tight text-[#081726]">
                Thư Mời Lễ Tốt Nghiệp
              </p>
              <p className="mt-1 text-xs font-medium text-[#176B3A]">
                Nguyễn Văn Thạnh · 04/12/2026
              </p>
            </motion.div>

            {/* Front Lower Pocket Triangle Overlay */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl"
            >
              <svg viewBox="0 0 440 302" className="h-full w-full" preserveAspectRatio="none">
                <polygon points="0,302 220,145 440,302" fill="#0F2438" stroke="#D4B478" strokeOpacity="0.35" strokeWidth="1" />
                <polygon points="0,0 220,155 0,302" fill="#122A40" stroke="#D4B478" strokeOpacity="0.25" strokeWidth="1" />
                <polygon points="440,0 220,155 440,302" fill="#122A40" stroke="#D4B478" strokeOpacity="0.25" strokeWidth="1" />
              </svg>
            </div>

            {/* 3D Animated Top Flap */}
            <motion.div
              animate={opening ? { rotateX: -175 } : { rotateX: 0 }}
              transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
              className="envelope-flap pointer-events-none absolute inset-x-0 top-0 z-20 h-[56%]"
            >
              <svg viewBox="0 0 440 170" className="h-full w-full drop-shadow-md" preserveAspectRatio="none">
                <polygon
                  points="0,0 440,0 220,165"
                  fill="#17344E"
                  stroke="#D4B478"
                  strokeOpacity="0.45"
                  strokeWidth="1.2"
                />
              </svg>
            </motion.div>

            {/* NLU Crest Seal */}
            <motion.div
              animate={opening ? { opacity: 0, scale: 0.85 } : { opacity: 1, scale: 1 }}
              transition={{ duration: 0.35 }}
              className="pointer-events-none absolute left-1/2 top-[48%] z-30 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-[#D4B478] bg-[#081726] p-1.5 shadow-lg transition-transform duration-200 group-hover:scale-105"
            >
              <img
                src="/assets/nlu-logo.png"
                alt="Huy hiệu NLU"
                className="h-full w-full object-contain"
              />
            </motion.div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleOpenClick}
          disabled={opening}
          className="inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-md bg-[#D4B478] px-7 py-3 text-sm font-semibold text-[#081726] shadow-lg transition-all hover:bg-[#e5c991] active:scale-[0.98] disabled:opacity-70"
        >
          <MailOpen className="h-4 w-4" />
          <span>{opening ? 'Đang mở thiệp...' : 'Mở thiệp mời'}</span>
        </button>

        <p className="mt-4 text-xs text-[#FFF8ED]/55">
          Nhấn để mở phong bì, phát video tốt nghiệp, pháo hoa và âm thanh kỷ niệm
        </p>
      </motion.div>
    </section>
  );
}
