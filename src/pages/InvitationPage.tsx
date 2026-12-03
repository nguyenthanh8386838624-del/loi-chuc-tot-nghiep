import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  BookOpen,
  CalendarPlus,
  Camera,
  CheckCircle2,
  MapPin,
  PenLine,
  Phone,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { Envelope3D } from '../components/Envelope3D';
import { FireworksCanvas } from '../components/FireworksCanvas';
import { CountdownTimer } from '../components/CountdownTimer';
import { RsvpSection } from '../components/RsvpSection';
import { musicPlayer } from '../lib/audio';
import type { EventSettings, InvitationPublic } from '../types';

const DEFAULT_EVENT: EventSettings = {
  graduate_name: 'Nguyễn Văn Thạnh',
  university: 'Trường Đại học Nông Lâm TP.HCM',
  ceremony_date: '04/12/2026',
  ceremony_day_label: 'Thứ Sáu, ngày 04 tháng 12 năm 2026',
  ceremony_time: '11h30 – 13h00',
  ceremony_location: 'Khu phố 9, Phường Linh Xuân, TP.HCM',
  contact_phone: '0352 169 819',
  event_iso_start: '2026-12-04T11:30:00+07:00',
  event_iso_end: '2026-12-04T13:00:00+07:00',
};

export function InvitationPage() {
  const { token } = useParams<{ token?: string }>();
  const [event, setEvent] = useState<EventSettings>(DEFAULT_EVENT);
  const [publicStats, setPublicStats] = useState<{ public_wishes_count: number; public_images_count: number }>({
    public_wishes_count: 0,
    public_images_count: 0,
  });
  const [invitation, setInvitation] = useState<InvitationPublic | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [loadingInvite, setLoadingInvite] = useState(Boolean(token));

  const [opened, setOpened] = useState(false);
  const [fireworksCount, setFireworksCount] = useState(0);
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [posterModalOpen, setPosterModalOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/public/event')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (data.event) setEvent((prev) => ({ ...prev, ...data.event }));
        if (data.stats) setPublicStats(data.stats);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!token) {
      setInvitation(null);
      setInviteError(null);
      setLoadingInvite(false);
      return;
    }

    let active = true;
    setLoadingInvite(true);
    setInviteError(null);

    fetch(`/api/invitations/${encodeURIComponent(token)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Không tìm thấy thiệp mời.');
        }
        return data;
      })
      .then((data) => {
        if (!active) return;
        setInvitation(data.invitation);
      })
      .catch((err) => {
        if (!active) return;
        setInviteError(err instanceof Error ? err.message : 'Thiệp mời không hợp lệ.');
      })
      .finally(() => {
        if (active) setLoadingInvite(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    if (opened && videoRef.current) {
      videoRef.current.currentTime = 0;
      videoRef.current.play().catch(() => {
        // Fallback if browser requires clicking play directly on video
      });
    }
  }, [opened]);

  useEffect(() => {
    return () => {
      musicPlayer.stop();
    };
  }, []);

  const handleOpenEnvelope = () => {
    setOpened(true);
    setFireworksCount((c) => c + 1);
    musicPlayer.start();
    setMusicPlaying(true);
  };

  const handleToggleMusic = () => {
    const next = musicPlayer.toggle();
    setMusicPlaying(next);
  };

  const handleDownloadIcs = () => {
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Graduation Memory Book 2026//VI',
      'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT',
      'UID:graduation-20261204-nvt@nlu.local',
      'DTSTAMP:20261203T050000Z',
      'DTSTART:20261204T043000Z',
      'DTEND:20261204T060000Z',
      `SUMMARY:Lễ tốt nghiệp ${event.graduate_name}`,
      `LOCATION:${event.university}\\, ${event.ceremony_location}`,
      'DESCRIPTION:Thân mời bạn đến dự lễ tốt nghiệp tại Trường Đại học Nông Lâm TP.HCM.',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const blob = new Blob([ics + '\r\n'], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'le-tot-nghiep-nguyen-van-thanh-2026.ics';
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  const scrollToRsvp = () => {
    const el = document.getElementById('rsvp-section');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const wishHref = token ? `/wishes/new?token=${encodeURIComponent(token)}` : '/wishes/new';
  const photoWishHref = token
    ? `/wishes/new?token=${encodeURIComponent(token)}&focus=photos`
    : '/wishes/new?focus=photos';
  const mapsUrl =
    'https://www.google.com/maps/search/?api=1&query=' +
    encodeURIComponent(`${event.university}, ${event.ceremony_location}`);

  return (
    <div className="min-h-screen bg-[#081726] text-[#FFF8ED]">
      <Navbar inviteToken={token || null} />
      <FireworksCanvas triggerCount={fireworksCount} />

      {loadingInvite ? (
        <main className="mx-auto flex min-h-[75vh] max-w-xl flex-col items-center justify-center px-4 text-center">
          <p className="font-editorial text-2xl text-[#D4B478]">Đang mở thư mời của bạn...</p>
        </main>
      ) : inviteError ? (
        <main className="mx-auto flex min-h-[75vh] max-w-xl flex-col items-center justify-center px-4 text-center">
          <div className="rounded-xl border border-[#D4B478]/30 bg-[#122A40] p-8">
            <h1 className="font-editorial text-3xl font-semibold text-[#FFF8ED]">
              Liên kết thiệp mời không khả dụng
            </h1>
            <p className="mt-3 text-sm text-[#FFF8ED]/75">{inviteError}</p>
            <Link
              to="/"
              className="mt-6 inline-flex min-h-[44px] items-center rounded-md bg-[#D4B478] px-5 py-2.5 text-sm font-semibold text-[#081726]"
            >
              Xem thiệp mời chung
            </Link>
          </div>
        </main>
      ) : !opened ? (
        <main>
          <Envelope3D guestName={invitation?.guest_name} onOpen={handleOpenEnvelope} />
        </main>
      ) : (
        <main className="relative z-10 mx-auto max-w-6xl px-4 pb-16 pt-6 sm:px-6">
          {/* Operational Control Ribbon */}
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-[#D4B478]/20 pb-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#FFF8ED]/80">
              <span className="font-medium text-[#D4B478]">{event.university}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{event.ceremony_date}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{event.ceremony_time}</span>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleToggleMusic}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[#D4B478]/35 px-3 py-1.5 text-xs font-medium text-[#FFF8ED] transition-colors hover:border-[#D4B478] hover:text-[#D4B478] whitespace-nowrap shrink-0"
              >
                {musicPlaying ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                <span>{musicPlaying ? 'Tắt nhạc nền' : 'Bật nhạc nền'}</span>
              </button>

              <button
                type="button"
                onClick={() => setFireworksCount((c) => c + 1)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[#D4B478]/35 px-3 py-1.5 text-xs font-medium text-[#D4B478] transition-colors hover:bg-[#D4B478]/10 whitespace-nowrap shrink-0"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Bắn pháo hoa</span>
              </button>
            </div>
          </div>

          {/* 2-Column Hero Split: Official Invitation Card + Graduation Video */}
          <motion.section
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
            className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12"
          >
            {/* Left Column: Formal Framed Editorial Invitation Card with Real Portrait & NLU Crest */}
            <motion.article
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.65, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              aria-label="Thiệp mời lễ tốt nghiệp chính thức"
              className="relative flex flex-col justify-between rounded-xl border border-[#D4B478]/45 bg-[#122A40] p-6 text-center shadow-xl sm:p-8 lg:col-span-6"
            >
              {/* Inner hairline double border */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-3 rounded-lg border border-[#D4B478]/25"
              />

              <div className="relative z-10 flex flex-col items-center">
                <motion.img
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.5, delay: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  src="/assets/nlu-logo.png"
                  alt="Logo chính thức Trường Đại học Nông Lâm TP.HCM"
                  className="h-16 w-16 object-contain"
                />

                <motion.p
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, delay: 0.25 }}
                  className="mt-4 text-sm font-medium text-[#D4B478]"
                >
                  Thân mời{' '}
                  <strong className="font-semibold text-[#FFF8ED]">
                    {invitation ? invitation.guest_name : 'Anh/Chị/Em/Bạn'}
                  </strong>
                </motion.p>

                <motion.h1
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: 0.32 }}
                  className="mt-1 font-editorial text-balance text-4xl font-semibold tracking-tight text-[#FFF8ED] sm:text-5xl"
                >
                  Lễ Tốt Nghiệp
                </motion.h1>

                <div className="my-4 h-px w-24 bg-[#D4B478]/60" />

                {/* Real Graduate Portrait — strictly preserved aspect ratio, never cropped or altered */}
                <motion.div
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.6, delay: 0.38, ease: [0.16, 1, 0.3, 1] }}
                  className="my-2 flex h-64 w-full items-center justify-center sm:h-72"
                >
                  <img
                    src="/assets/graduate-portrait.png"
                    alt="Nguyễn Văn Thạnh trong lễ phục tốt nghiệp"
                    className="h-full w-auto max-w-full object-contain"
                  />
                </motion.div>

                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: 0.46 }}
                  className="w-full"
                >
                  <h2 className="mt-3 font-editorial text-3xl font-semibold text-[#FFF8ED]">
                    {event.graduate_name}
                  </h2>

                  <p className="mt-1 text-base font-medium text-[#FFF8ED]/90">
                    {event.university}
                  </p>
                  <p className="mt-1 text-xs text-[#FFF8ED]/70">
                    {event.ceremony_location}
                  </p>

                  <div className="mt-5 w-full border-t border-[#D4B478]/20 pt-4">
                    <p className="font-mono text-xl font-semibold text-[#D4B478] tabular-nums">
                      {event.ceremony_time}
                    </p>
                    <p className="mt-1 text-sm text-[#FFF8ED]/90">
                      {event.ceremony_day_label}
                    </p>
                    <a
                      href={`tel:${event.contact_phone.replace(/\s+/g, '')}`}
                      className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-[#D4B478] hover:underline tabular-nums"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      <span>{event.contact_phone}</span>
                    </a>
                  </div>

                  <p className="mx-auto mt-5 max-w-md font-editorial text-lg italic leading-relaxed text-[#FFF8ED]/85">
                    “Sự hiện diện của Anh/Chị/Em/Bạn là niềm vui và là món quà ý nghĩa trong ngày đặc biệt này của mình!”
                  </p>
                </motion.div>
              </div>

              <div className="relative z-10 mt-5 flex justify-center">
                <button
                  type="button"
                  onClick={() => setPosterModalOpen(true)}
                  className="text-xs font-medium text-[#D4B478] underline underline-offset-4 transition-colors hover:text-[#FFF8ED]"
                >
                  Xem ảnh thiệp mời gốc toàn màn hình
                </button>
              </div>
            </motion.article>

            {/* Right Column: Official Graduation MP4 Video + Ceremony Editorial Summary */}
            <motion.div
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.65, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col justify-between gap-6 lg:col-span-6"
            >
              <div className="overflow-hidden rounded-xl border border-[#D4B478]/35 bg-[#040D16]">
                <div className="flex items-center justify-between border-b border-[#D4B478]/20 bg-[#122A40]/70 px-4 py-2.5">
                  <span className="text-xs font-medium tracking-wider text-[#D4B478] uppercase">
                    Video Thiệp Tốt Nghiệp 2026
                  </span>
                  <span className="text-xs text-[#FFF8ED]/60">Nhấn vào video để bật/tắt âm thanh</span>
                </div>
                <div className="flex items-center justify-center bg-black">
                  <video
                    ref={videoRef}
                    controls
                    playsInline
                    preload="metadata"
                    poster="/assets/video-poster.jpg"
                    className="max-h-[540px] w-full object-contain"
                  >
                    <source
                      src="/assets/aistudio/Thiep-tot-nghiep-NLU-V3_72d6327d.mp4"
                      type="video/mp4"
                    />
                    Trình duyệt của bạn không hỗ trợ phát video MP4.
                  </video>
                </div>
              </div>

              {/* Ceremony Details & Direct Actions */}
              <div className="rounded-xl border border-[#D4B478]/25 bg-[#122A40]/70 p-6">
                <p className="text-xs font-medium tracking-[0.18em] text-[#D4B478] uppercase">
                  Lưu giữ thanh xuân cùng nhau
                </p>
                <p className="mt-2 text-sm leading-relaxed text-[#FFF8ED]/80">
                  Dù bạn có thể đến tham dự trực tiếp tại Đại học Nông Lâm hay gửi lời chúc từ phương xa, hãy để lại đôi dòng kỷ niệm và những bức ảnh đáng nhớ trong cuốn sổ lưu niệm của mình.
                </p>

                <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Link
                    to={wishHref}
                    className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-md bg-[#D4B478] px-4 py-2.5 text-sm font-semibold text-[#081726] transition-colors hover:bg-[#e5c991]"
                  >
                    <PenLine className="h-4 w-4" />
                    <span>Gửi lời chúc</span>
                  </Link>

                  <Link
                    to={photoWishHref}
                    className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-md bg-[#176B3A] px-4 py-2.5 text-sm font-semibold text-[#FFF8ED] transition-colors hover:bg-[#1e8349]"
                  >
                    <Camera className="h-4 w-4" />
                    <span>Gửi ảnh kỷ niệm</span>
                  </Link>

                  {invitation ? (
                    <button
                      type="button"
                      onClick={scrollToRsvp}
                      className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-md border border-[#D4B478]/45 px-4 py-2.5 text-sm font-medium text-[#FFF8ED] transition-colors hover:bg-[#D4B478]/10"
                    >
                      <CheckCircle2 className="h-4 w-4 text-[#D4B478]" />
                      <span>Xác nhận tham dự</span>
                    </button>
                  ) : (
                    <Link
                      to="/memories"
                      className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-md border border-[#D4B478]/45 px-4 py-2.5 text-sm font-medium text-[#FFF8ED] transition-colors hover:bg-[#D4B478]/10"
                    >
                      <BookOpen className="h-4 w-4 text-[#D4B478]" />
                      <span>Mở sổ lưu niệm</span>
                    </Link>
                  )}

                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-md border border-[#D4B478]/45 px-4 py-2.5 text-sm font-medium text-[#FFF8ED] transition-colors hover:bg-[#D4B478]/10"
                  >
                    <MapPin className="h-4 w-4 text-[#D4B478]" />
                    <span>Chỉ đường</span>
                  </a>

                  <button
                    type="button"
                    onClick={handleDownloadIcs}
                    className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-md border border-[#D4B478]/35 px-4 py-2.5 text-sm font-medium text-[#FFF8ED] transition-colors hover:bg-[#D4B478]/10 sm:col-span-2"
                  >
                    <CalendarPlus className="h-4 w-4 text-[#D4B478]" />
                    <span>Lưu lịch hẹn (.ics)</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.section>

          {/* Countdown Strip */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.25 }}
            className="mt-10"
          >
            <CountdownTimer startIso={event.event_iso_start} endIso={event.event_iso_end} />
          </motion.div>

          {/* RSVP Section (shown for personalized invitation links) */}
          {invitation ? (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.3 }}
              className="mt-10"
            >
              <RsvpSection invitation={invitation} onUpdated={setInvitation} />
            </motion.div>
          ) : (
            <motion.section
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.3 }}
              id="rsvp-section"
              className="mt-10 rounded-xl border border-[#D4B478]/25 bg-[#122A40]/60 p-6 sm:p-8"
            >
              <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
                <div className="max-w-2xl">
                  <p className="text-xs font-medium tracking-[0.18em] text-[#D4B478] uppercase">
                    Xác nhận tham dự &amp; Sổ lưu niệm
                  </p>
                  <h2 className="mt-1 font-editorial text-2xl font-semibold text-[#FFF8ED]">
                    Bạn có đường link thiệp mời cá nhân?
                  </h2>
                  <p className="mt-1.5 text-sm text-[#FFF8ED]/75">
                    Nếu nhận được đường dẫn riêng (/invite/...), hãy mở link đó để xác nhận tham dự. Bạn cũng có thể ghé thăm Sổ Lưu Niệm để đọc những lời chúc đã được chia sẻ ({publicStats.public_wishes_count} lời chúc · {publicStats.public_images_count} bức ảnh).
                  </p>
                </div>
                <div className="flex flex-wrap gap-3 shrink-0">
                  <Link
                    to="/memories"
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[#D4B478]/50 px-5 py-2.5 text-sm font-medium text-[#FFF8ED] transition-transform duration-150 hover:-translate-y-0.5 hover:bg-[#D4B478]/10 active:scale-[0.98] whitespace-nowrap"
                  >
                    <BookOpen className="h-4 w-4 text-[#D4B478]" />
                    <span>Xem Sổ Lưu Niệm</span>
                  </Link>
                </div>
              </div>
            </motion.section>
          )}

          {/* Editorial Footer */}
          <footer className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-[#D4B478]/20 pt-6 text-xs text-[#FFF8ED]/60 sm:flex-row sm:items-center">
            <p>
              {event.graduate_name} · {event.university} · Lễ Tốt Nghiệp 2026
            </p>
            <div className="flex items-center gap-5">
              <Link to="/memories" className="hover:text-[#D4B478]">
                Sổ lưu niệm
              </Link>
              <Link to={wishHref} className="hover:text-[#D4B478]">
                Gửi lời chúc
              </Link>
              <Link to="/admin" className="hover:text-[#D4B478]">
                Quản trị
              </Link>
            </div>
          </footer>
        </main>
      )}

      {/* Original High-Resolution Invitation Image Lightbox */}
      <AnimatePresence>
        {posterModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            role="dialog"
            aria-modal="true"
            aria-label="Ảnh thiệp mời tốt nghiệp gốc"
            onClick={() => setPosterModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="relative max-h-[92vh] max-w-lg overflow-hidden rounded-xl border border-[#D4B478]/40 bg-[#081726]"
            >
              <button
                type="button"
                onClick={() => setPosterModalOpen(false)}
                aria-label="Đóng ảnh thiệp mời"
                className="absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-[#D4B478]/40 bg-[#081726]/85 text-[#FFF8ED] hover:bg-[#122A40]"
              >
                <X className="h-5 w-5" />
              </button>
              <img
                src="/assets/aistudio/thiepmoi_568f613c.png"
                alt="Thiệp mời lễ tốt nghiệp Nguyễn Văn Thạnh"
                className="max-h-[88vh] w-auto object-contain"
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
