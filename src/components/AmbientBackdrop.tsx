import { motion, useReducedMotion } from 'motion/react';

const MOTES = [
  { left: '6%', top: '18%', size: 4, duration: 7.5, delay: 0 },
  { left: '12%', top: '52%', size: 3, duration: 9.2, delay: 1.4 },
  { left: '8%', top: '78%', size: 5, duration: 8.4, delay: 0.7 },
  { left: '88%', top: '22%', size: 4, duration: 8.8, delay: 0.9 },
  { left: '93%', top: '48%', size: 3, duration: 7.8, delay: 2.1 },
  { left: '85%', top: '76%', size: 5, duration: 9.6, delay: 0.3 },
  { left: '22%', top: '12%', size: 3, duration: 10.2, delay: 1.8 },
  { left: '74%', top: '14%', size: 3, duration: 9.0, delay: 2.5 },
];

export function AmbientBackdrop() {
  const reduced = useReducedMotion();

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* Subtle architectural radial glow */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 70% 50% at 50% 0%, rgba(23, 107, 58, 0.14) 0%, rgba(18, 42, 64, 0.32) 45%, transparent 75%)',
        }}
      />

      {!reduced &&
        MOTES.map((mote, i) => (
          <motion.span
            key={i}
            style={{
              left: mote.left,
              top: mote.top,
              width: mote.size,
              height: mote.size,
            }}
            initial={{ opacity: 0.1, y: 0 }}
            animate={{
              opacity: [0.12, 0.52, 0.12],
              y: [0, -26, 0],
              scale: [1, 1.25, 1],
            }}
            transition={{
              duration: mote.duration,
              delay: mote.delay,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
            className="absolute rounded-full bg-[#D4B478]"
          />
        ))}
    </div>
  );
}
