import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, ChevronRight, Mail, MailOpen, PenLine, Star, X } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import type { PublicMemory, Relationship } from '../types';

const FILTERS: Array<'Tất cả' | Relationship> = [
  'Tất cả',
  'Bạn bè',
  'Gia đình',
  'Anh chị',
  'Em',
  'Thầy cô',
  'Đồng nghiệp',
  'Khác',
];

interface LightboxState {
  memory: PublicMemory;
  index: number;
}

export function MemoriesPage() {
  const [memories, setMemories] = useState<PublicMemory[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [filter, setFilter] = useState<'Tất cả' | Relationship>('Tất cả');
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openLetters, setOpenLetters] = useState<Record<number, boolean>>({});
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);

  const loadMemories = useCallback(
    async (targetPage: number, append: boolean, rel: 'Tất cả' | Relationship) => {
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const params = new URLSearchParams({
          page: String(targetPage),
          limit: '9',
        });
        if (rel !== 'Tất cả') {
          params.set('relationship', rel);
        }

        const res = await fetch(`/api/memories?${params.toString()}`);
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Không thể tải sổ lưu niệm.');
        }

        const items = data.memories as PublicMemory[];
        setMemories((prev) => (append ? [...prev, ...items] : items));
        setPage(targetPage);
        setHasMore(Boolean(data.pagination?.hasMore));
        setTotal(Number(data.pagination?.total || 0));

        // Open the first 3 letters gently by default for immediate editorial reading
        if (!append) {
          const defaults: Record<number, boolean> = {};
          items.slice(0, 3).forEach((m) => {
            defaults[m.id] = true;
          });
          setOpenLetters(defaults);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Lỗi kết nối.');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadMemories(1, false, filter);
  }, [filter, loadMemories]);

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightbox(null);
      } else if (e.key === 'ArrowRight') {
        setLightbox((prev) =>
          prev && prev.memory.images.length > 1
            ? { ...prev, index: (prev.index + 1) % prev.memory.images.length }
            : prev
        );
      } else if (e.key === 'ArrowLeft') {
        setLightbox((prev) =>
          prev && prev.memory.images.length > 1
            ? {
                ...prev,
                index: (prev.index - 1 + prev.memory.images.length) % prev.memory.images.length,
              }
            : prev
        );
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightbox]);

  const toggleLetter = (id: number) => {
    setOpenLetters((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="min-h-screen bg-[#081726] text-[#FFF8ED]">
      <Navbar />

      <main className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
        {/* Editorial Monograph Header */}
        <header className="border-b border-[#D4B478]/25 pb-8">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-medium tracking-[0.2em] text-[#D4B478] uppercase">
                Album Thanh Xuân · Đại học Nông Lâm TP.HCM
              </p>
              <h1 className="mt-2 font-editorial text-balance text-4xl font-semibold text-[#FFF8ED] sm:text-5xl">
                Sổ Lưu Niệm Tốt Nghiệp 2026
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#FFF8ED]/75 sm:text-base">
                Những bức thư viết tay, khoảnh khắc Polaroid và lời chúc công khai đã được gửi tặng Nguyễn Văn Thạnh trong hành trình tốt nghiệp.
              </p>
            </div>

            <div className="flex items-center gap-4 shrink-0">
              <span className="font-mono text-xs text-[#D4B478] tabular-nums">
                {total} bức thư được lưu giữ
              </span>
              <Link
                to="/wishes/new"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-[#D4B478] px-5 py-2.5 text-sm font-semibold text-[#081726] hover:bg-[#e5c991] whitespace-nowrap"
              >
                <PenLine className="h-4 w-4" />
                <span>Viết lưu bút</span>
              </Link>
            </div>
          </div>

          {/* Interactive Relationship Filter Bar */}
          <div
            role="group"
            aria-label="Lọc theo mối quan hệ"
            className="mt-7 flex flex-wrap items-center gap-1.5 rounded-lg bg-[#122A40]/80 p-1.5"
          >
            {FILTERS.map((item) => {
              const active = filter === item;
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => setFilter(item)}
                  className={`min-h-[38px] rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#D4B478] text-[#081726] font-semibold'
                      : 'text-[#FFF8ED]/75 hover:text-[#FFF8ED]'
                  }`}
                >
                  {item}
                </button>
              );
            })}
          </div>
        </header>

        {/* Timeline Content */}
        {loading ? (
          <div className="py-20 text-center text-sm text-[#FFF8ED]/65">
            Đang mở cuốn album thanh xuân...
          </div>
        ) : error ? (
          <div className="mt-10 rounded-xl border border-rose-400/30 bg-[#122A40] p-8 text-center">
            <p className="text-sm text-rose-200">{error}</p>
            <button
              type="button"
              onClick={() => void loadMemories(1, false, filter)}
              className="mt-4 rounded-md bg-[#D4B478] px-4 py-2 text-xs font-semibold text-[#081726]"
            >
              Thử lại
            </button>
          </div>
        ) : memories.length === 0 ? (
          <div className="mt-12 rounded-2xl border border-[#D4B478]/25 bg-[#122A40]/60 p-12 text-center">
            <h2 className="font-editorial text-2xl font-semibold text-[#FFF8ED]">
              Chưa có trang lưu niệm công khai nào ở mục này
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-[#FFF8ED]/70">
              Hãy là người đầu tiên viết đôi dòng kỷ niệm và chia sẻ những bức ảnh đẹp cùng Nguyễn Văn Thạnh.
            </p>
            <Link
              to="/wishes/new"
              className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-md bg-[#D4B478] px-5 py-2.5 text-sm font-semibold text-[#081726]"
            >
              <PenLine className="h-4 w-4" />
              <span>Gửi lời chúc đầu tiên</span>
            </Link>
          </div>
        ) : (
          <div className="relative mt-10 space-y-8 border-l border-[#D4B478]/30 pl-5 sm:pl-8">
            {memories.map((memory, memIdx) => {
              const isOpen = Boolean(openLetters[memory.id]);
              const dateLabel = new Date(memory.created_at + 'Z').toLocaleDateString('vi-VN', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
              });

              return (
                <motion.article
                  key={memory.id}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.1 }}
                  transition={{ duration: 0.45, delay: Math.min(memIdx * 0.06, 0.3), ease: [0.16, 1, 0.3, 1] }}
                  className="relative"
                >
                  {/* Timeline Node Marker */}
                  <span
                    aria-hidden="true"
                    className="absolute -left-[25px] top-6 h-2.5 w-2.5 rounded-full border border-[#D4B478] bg-[#081726] sm:-left-[37px]"
                  />

                  <div className="overflow-hidden rounded-xl border border-[#D4B478]/35 bg-[#FFF8ED] text-[#081726] shadow-lg">
                    {/* Letter Header (Click to unfold / fold) */}
                    <button
                      type="button"
                      onClick={() => toggleLetter(memory.id)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left transition-colors hover:bg-[#081726]/[0.03]"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#081726]/65">
                          <span className="font-medium text-[#176B3A]">{memory.relationship}</span>
                          <span aria-hidden="true">·</span>
                          <time className="font-mono tabular-nums">{dateLabel}</time>
                          {memory.images.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">{memory.images.length} ảnh kỷ niệm</span>
                            </>
                          )}
                          {memory.is_favorite && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 font-medium text-[#9A6E24]">
                                <Star className="h-3 w-3 fill-[#D4B478] text-[#D4B478]" />
                                Kỷ niệm trân quý
                              </span>
                            </>
                          )}
                        </div>
                        <h2 className="mt-1 font-editorial text-2xl font-semibold text-[#081726] truncate">
                          Thư từ {memory.sender_name}
                        </h2>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 text-xs font-semibold text-[#122A40]">
                        {isOpen ? (
                          <>
                            <MailOpen className="h-4 w-4 text-[#176B3A]" />
                            <span className="hidden sm:inline">Thu gọn</span>
                          </>
                        ) : (
                          <>
                            <Mail className="h-4 w-4 text-[#9A6E24]" />
                            <span>Mở bức thư</span>
                          </>
                        )}
                      </div>
                    </button>

                    {/* Unfolding Letter Body + Polaroid Gallery */}
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          initial={{ opacity: 0, y: -6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                          className="border-t border-[#081726]/10 px-6 pb-7 pt-5"
                        >
                          <div className="max-w-2xl space-y-4">
                            <p className="whitespace-pre-line font-editorial text-xl leading-relaxed text-[#081726]">
                              {memory.message}
                            </p>

                            {memory.memory_story && (
                              <div className="border-t border-[#081726]/10 pt-3">
                                <p className="text-xs font-semibold tracking-wider text-[#176B3A] uppercase">
                                  Kỷ niệm đáng nhớ
                                </p>
                                <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-[#122A40]">
                                  {memory.memory_story}
                                </p>
                              </div>
                            )}
                          </div>

                          {/* Polaroid Photo Strip */}
                          {memory.images.length > 0 && (
                            <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3">
                              {memory.images.map((img, idx) => (
                                <motion.button
                                  key={img.id}
                                  type="button"
                                  whileHover={{ y: -5, rotate: 0, scale: 1.02 }}
                                  whileTap={{ scale: 0.98 }}
                                  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                                  onClick={() => setLightbox({ memory, index: idx })}
                                  className={`group flex flex-col bg-white p-3 pb-5 shadow-md ring-1 ring-[#081726]/10 ${
                                    idx % 2 === 0 ? 'sm:-rotate-1' : 'sm:rotate-1'
                                  }`}
                                >
                                  <div className="aspect-[4/3] w-full overflow-hidden bg-[#f4efe4]">
                                    <img
                                      src={img.thumbnail_url}
                                      alt={`Ảnh kỷ niệm của ${memory.sender_name}`}
                                      loading="lazy"
                                      referrerPolicy="no-referrer"
                                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                                    />
                                  </div>
                                  <span className="mt-3 text-left font-editorial text-sm italic text-[#122A40]">
                                    {memory.sender_name} · #{idx + 1}
                                  </span>
                                </motion.button>
                              ))}
                            </div>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}

        {/* Load More Pagination */}
        {hasMore && (
          <div className="mt-10 text-center">
            <button
              type="button"
              onClick={() => void loadMemories(page + 1, true, filter)}
              disabled={loadingMore}
              className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-[#D4B478]/50 px-6 py-2.5 text-sm font-semibold text-[#D4B478] hover:bg-[#D4B478]/10 disabled:opacity-60"
            >
              {loadingMore ? 'Đang tải thêm...' : 'Xem thêm trang lưu niệm'}
            </button>
          </div>
        )}
      </main>

      {/* Fullscreen Polaroid Lightbox */}
      <AnimatePresence>
        {lightbox && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            role="dialog"
            aria-modal="true"
            aria-label="Xem ảnh kỷ niệm toàn màn hình"
            onClick={() => setLightbox(null)}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/92 p-4"
          >
            <div className="flex w-full max-w-5xl items-center justify-between pb-3 text-xs text-[#FFF8ED]/80">
              <span>
                {lightbox.memory.sender_name} · Ảnh {lightbox.index + 1}/{lightbox.memory.images.length}
              </span>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                aria-label="Đóng trình xem ảnh"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-black/50 text-white hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <motion.div
              key={`${lightbox.memory.id}-${lightbox.index}`}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="relative flex max-h-[82vh] w-full max-w-5xl items-center justify-center"
            >
              {lightbox.memory.images.length > 1 && (
                <button
                  type="button"
                  aria-label="Ảnh trước"
                  onClick={() =>
                    setLightbox((prev) =>
                      prev
                        ? {
                            ...prev,
                            index:
                              (prev.index - 1 + prev.memory.images.length) %
                              prev.memory.images.length,
                          }
                        : null
                    )
                  }
                  className="absolute left-2 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/90"
                >
                  <ChevronLeft className="h-6 w-6" />
                </button>
              )}

              <img
                src={lightbox.memory.images[lightbox.index].url}
                alt={`Kỷ niệm cùng ${lightbox.memory.sender_name}`}
                referrerPolicy="no-referrer"
                className="max-h-[78vh] w-auto max-w-full rounded object-contain"
              />

              {lightbox.memory.images.length > 1 && (
                <button
                  type="button"
                  aria-label="Ảnh tiếp theo"
                  onClick={() =>
                    setLightbox((prev) =>
                      prev
                        ? {
                            ...prev,
                            index: (prev.index + 1) % prev.memory.images.length,
                          }
                        : null
                    )
                  }
                  className="absolute right-2 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/90"
                >
                  <ChevronRight className="h-6 w-6" />
                </button>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
