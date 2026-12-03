import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { MailOpen } from 'lucide-react';

interface Envelope3DProps {
  guestName?: string | null;
  onOpen: () => void;
}

export function Envelope3D({ guestName, onOpen }: Envelope3DProps) {
  const [opening, setOpening] = useState(false);
  const reduced = useReducedMotion();

  const handleOpenClick = () => {
    if (opening) return;
    setOpening(true);
    window.setTimeout(() => {
      onOpen();
    }, reduced ? 120 : 900);
  };

  return (
    <section className="mx-auto flex min-h-[calc(100vh-72px)] max-w-3xl flex-col items-center justify-center px-4 py-12">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-lg text-center"
      >
        <motion.p
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.08 }}
          className="mb-3 text-xs font-medium tracking-[0.22em] text-[#D4B478] uppercase"
        >
          Trường Đại học Nông Lâm TP.HCM · 04.12.2026
        </motion.p>
        <motion.h1
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.16 }}
          className="font-editorial text-balance text-3xl font-semibold text-[#FFF8ED] sm:text-5xl"
        >
          Bạn có một lời mời đặc biệt
        </motion.h1>
        {guestName && (
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.24 }}
            className="mt-3 text-base text-[#FFF8ED]/85"
          >
            Trân trọng kính mời <span className="font-semibold text-[#D4B478]">{guestName}</span>
          </motion.p>
        )}

        {/* 3D Interactive Envelope */}
        <motion.div
          animate={
            opening
              ? { scale: 1.03, y: 10 }
              : reduced
                ? {}
                : { y: [0, -6, 0] }
          }
          transition={
            opening
              ? { duration: 0.5 }
              : { duration: 4.5, repeat: Infinity, ease: 'easeInOut' }
          }
          className="envelope-scene relative mx-auto mt-10 mb-8 w-full max-w-[440px]"
        >
          <motion.div
            whileHover={opening ? undefined : { scale: 1.02 }}
            whileTap={opening ? undefined : { scale: 0.99 }}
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
            {/* Soft Gold Aura behind envelope */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-3 rounded-2xl bg-[#D4B478]/10 opacity-70 blur-xl transition-opacity duration-300 group-hover:opacity-100"
            />

            {/* Envelope Back Body */}
            <div className="absolute inset-0 rounded-xl border border-[#D4B478]/50 bg-[#122A40] shadow-2xl" />

            {/* Inner Rising Ivory Invitation Card Preview */}
            <motion.div
              animate={opening ? { y: -76, scale: 1.02, opacity: 1 } : { y: 0, scale: 1, opacity: 0.96 }}
              transition={{ duration: 0.72, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
              className="absolute inset-x-4 top-3 bottom-3 flex flex-col items-center justify-center rounded-lg border border-[#D4B478]/55 bg-[#FFF8ED] px-5 py-4 text-[#081726] shadow-md"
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
                <polygon points="0,302 220,145 440,302" fill="#0F2438" stroke="#D4B478" strokeOpacity="0.38" strokeWidth="1" />
                <polygon points="0,0 220,155 0,302" fill="#122A40" stroke="#D4B478" strokeOpacity="0.28" strokeWidth="1" />
                <polygon points="440,0 220,155 440,302" fill="#122A40" stroke="#D4B478" strokeOpacity="0.28" strokeWidth="1" />
              </svg>
            </div>

            {/* 3D Animated Top Flap */}
            <motion.div
              animate={opening ? { rotateX: -178 } : { rotateX: 0 }}
              transition={{ duration: 0.68, ease: [0.16, 1, 0.3, 1] }}
              className="envelope-flap pointer-events-none absolute inset-x-0 top-0 z-20 h-[56%]"
            >
              <svg viewBox="0 0 440 170" className="h-full w-full drop-shadow-md" preserveAspectRatio="none">
                <polygon
                  points="0,0 440,0 220,165"
                  fill="#17344E"
                  stroke="#D4B478"
                  strokeOpacity="0.5"
                  strokeWidth="1.2"
                />
              </svg>
            </motion.div>

            {/* NLU Crest Wax Seal */}
            <motion.div
              animate={
                opening
                  ? { opacity: 0, scale: 0.75, rotate: -12 }
                  : reduced
                    ? { opacity: 1, scale: 1 }
                    : { opacity: 1, scale: [1, 1.05, 1] }
              }
              transition={
                opening
                  ? { duration: 0.32 }
                  : { duration: 2.8, repeat: Infinity, ease: 'easeInOut' }
              }
              className="pointer-events-none absolute left-1/2 top-[48%] z-30 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-[#D4B478] bg-[#081726] p-1.5 shadow-xl"
            >
              <img
                src="/assets/nlu-logo.png"
                alt="Huy hiệu NLU"
                className="h-full w-full object-contain"
              />
            </motion.div>
          </motion.div>
        </motion.div>

        <motion.button
          type="button"
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.97 }}
          onClick={handleOpenClick}
          disabled={opening}
          className="inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-md bg-[#D4B478] px-7 py-3 text-sm font-semibold text-[#081726] shadow-lg transition-colors hover:bg-[#e5c991] disabled:opacity-70"
        >
          <MailOpen className="h-4 w-4" />
          <span>{opening ? 'Đang mở thiệp...' : 'Mở thiệp mời'}</span>
        </motion.button>

        <p className="mt-4 text-xs text-[#FFF8ED]/55">
          Nhấn để mở phong bì, phát video tốt nghiệp, pháo hoa và âm thanh kỷ niệm
        </p>
      </motion.div>
    </section>
  );
}
