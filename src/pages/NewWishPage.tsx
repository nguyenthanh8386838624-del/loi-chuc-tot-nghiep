import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, BookOpen, Check, ImagePlus, Lock, Mail, Send, Trash2, Users } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import type { Relationship } from '../types';

const RELATIONSHIPS: Relationship[] = [
  'Bạn bè',
  'Gia đình',
  'Anh chị',
  'Em',
  'Thầy cô',
  'Đồng nghiệp',
  'Khác',
];

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_FILES = 5;
const MAX_BYTES = 5 * 1024 * 1024;

interface PreviewFile {
  id: string;
  file: File;
  previewUrl: string;
}

function makeIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `wish-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function NewWishPage() {
  const [searchParams] = useSearchParams();
  const inviteToken = searchParams.get('token');
  const focusPhotos = searchParams.get('focus') === 'photos';

  const [senderName, setSenderName] = useState('');
  const [relationship, setRelationship] = useState<Relationship>('Bạn bè');
  const [message, setMessage] = useState('');
  const [memoryStory, setMemoryStory] = useState('');
  const [visibility, setVisibility] = useState<'private' | 'public'>('private');
  const [consentShareImages, setConsentShareImages] = useState(false);
  const [previews, setPreviews] = useState<PreviewFile[]>([]);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => makeIdempotencyKey());

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (inviteToken) {
      fetch(`/api/invitations/${encodeURIComponent(inviteToken)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.invitation?.guest_name) {
            setSenderName((prev) => prev || data.invitation.guest_name);
          }
        })
        .catch(() => {});
    }
  }, [inviteToken]);

  useEffect(() => {
    if (focusPhotos && uploadSectionRef.current) {
      uploadSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [focusPhotos]);

  useEffect(() => {
    return () => {
      for (const p of previews) {
        URL.revokeObjectURL(p.previewUrl);
      }
    };
  }, [previews]);

  const handleSelectFiles = (e: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files || []);
    e.target.value = '';
    setError(null);

    if (selected.length === 0) return;

    if (previews.length + selected.length > MAX_FILES) {
      setError(`Bạn chỉ có thể tải lên tối đa ${MAX_FILES} ảnh kỷ niệm.`);
      return;
    }

    const nextPreviews: PreviewFile[] = [];
    for (const file of selected) {
      if (!ALLOWED_MIMES.has(file.type)) {
        setError(`Ảnh "${file.name}" không hợp lệ. Chỉ hỗ trợ JPEG, PNG hoặc WebP.`);
        continue;
      }
      if (file.size > MAX_BYTES) {
        setError(`Ảnh "${file.name}" vượt quá giới hạn 5 MB.`);
        continue;
      }
      nextPreviews.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }

    if (nextPreviews.length > 0) {
      setPreviews((prev) => [...prev, ...nextPreviews]);
    }
  };

  const removePreview = (id: string) => {
    setPreviews((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting || submitted) return;

    setError(null);
    if (!senderName.trim()) {
      setError('Vui lòng nhập tên của bạn.');
      return;
    }
    if (message.trim().length < 2) {
      setError('Vui lòng viết lời chúc tốt nghiệp.');
      return;
    }
    if (previews.length > 0 && !consentShareImages) {
      setError('Vui lòng xác nhận quyền chia sẻ hình ảnh trước khi gửi.');
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('sender_name', senderName.trim());
      formData.append('relationship', relationship);
      formData.append('message', message.trim());
      formData.append('memory_story', memoryStory.trim());
      formData.append('visibility', visibility);
      formData.append('consent_share_images', String(consentShareImages));
      formData.append('idempotency_key', idempotencyKey);
      if (inviteToken) {
        formData.append('invite_token', inviteToken);
      }
      for (const item of previews) {
        formData.append('images', item.file);
      }

      const res = await fetch('/api/wishes', {
        method: 'POST',
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Không thể gửi lời chúc. Vui lòng thử lại.');
      }

      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Có lỗi xảy ra khi gửi lời chúc.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetForAnother = () => {
    for (const p of previews) {
      URL.revokeObjectURL(p.previewUrl);
    }
    setPreviews([]);
    setMessage('');
    setMemoryStory('');
    setConsentShareImages(false);
    setVisibility('private');
    setIdempotencyKey(makeIdempotencyKey());
    setSubmitted(false);
    setError(null);
  };

  const backToInviteUrl = inviteToken ? `/invite/${inviteToken}` : '/';

  return (
    <div className="min-h-screen bg-[#081726] text-[#FFF8ED]">
      <Navbar inviteToken={inviteToken} />

      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
        <Link
          to={backToInviteUrl}
          className="inline-flex items-center gap-2 text-xs font-medium text-[#D4B478] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Quay lại thiệp mời</span>
        </Link>

        {submitted ? (
          <motion.section
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
            className="mt-8 rounded-2xl border border-[#D4B478]/45 bg-[#FFF8ED] p-8 text-center text-[#081726] shadow-2xl sm:p-12"
          >
            {/* Animated Flying Letter + Wax Seal Checkmark */}
            <div className="relative mx-auto h-24 w-24">
              <motion.div
                initial={{ y: 24, x: -24, opacity: 0, rotate: -14, scale: 0.8 }}
                animate={{
                  y: [24, -18, -32],
                  x: [-24, 16, 44],
                  opacity: [0, 1, 0],
                  rotate: [-14, 6, 14],
                  scale: [0.8, 1.05, 0.7],
                }}
                transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
                className="pointer-events-none absolute inset-0 flex items-center justify-center text-[#176B3A]"
              >
                <Mail className="h-10 w-10" />
              </motion.div>

              <motion.div
                initial={{ scale: 0.5, opacity: 0, rotate: -20 }}
                animate={{ scale: 1, opacity: 1, rotate: 0 }}
                transition={{ duration: 0.65, delay: 0.35, type: 'spring', stiffness: 220, damping: 16 }}
                className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border-2 border-[#D4B478] bg-[#081726] text-[#D4B478] shadow-xl"
              >
                <Check className="h-9 w-9" />
              </motion.div>
            </div>

            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.45 }}
              className="mt-4 text-xs font-semibold tracking-[0.2em] text-[#176B3A] uppercase"
            >
              Bức thư đã được gửi đi
            </motion.p>
            <motion.h1
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.52 }}
              className="mt-2 font-editorial text-3xl font-semibold text-[#081726] sm:text-4xl"
            >
              Cảm ơn {senderName}!
            </motion.h1>
            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.6 }}
              className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-[#122A40]"
            >
              “Cảm ơn bạn đã trở thành một phần trong thanh xuân của mình. Những lời chúc này sẽ được mình lưu giữ thật lâu!”
            </motion.p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link
                to={backToInviteUrl}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-[#081726] px-5 py-2.5 text-sm font-semibold text-[#FFF8ED] hover:bg-[#122A40]"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Quay lại trang thiệp mời</span>
              </Link>
              <Link
                to="/memories"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[#081726]/25 px-5 py-2.5 text-sm font-semibold text-[#081726] hover:bg-[#081726]/5"
              >
                <BookOpen className="h-4 w-4" />
                <span>Xem Sổ Lưu Niệm</span>
              </Link>
              <button
                type="button"
                onClick={resetForAnother}
                className="inline-flex min-h-[44px] items-center gap-2 px-4 py-2 text-sm font-medium text-[#176B3A] underline underline-offset-4"
              >
                Gửi thêm lời chúc khác
              </button>
            </div>
          </motion.section>
        ) : (
          <motion.section
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="mt-6"
          >
            <header className="mb-8">
              <p className="text-xs font-medium tracking-[0.18em] text-[#D4B478] uppercase">
                Sổ Lưu Niệm Tốt Nghiệp 2026 · Nguyễn Văn Thạnh
              </p>
              <h1 className="mt-2 font-editorial text-balance text-4xl font-semibold text-[#FFF8ED] sm:text-5xl">
                Gửi mình một lời chúc nhé!
              </h1>
              <p className="mt-3 max-w-2xl text-base leading-relaxed text-[#FFF8ED]/80">
                Thanh xuân rồi sẽ trở thành kỷ niệm. Hãy để lại đôi dòng, để nhiều năm sau khi nhìn lại, mình vẫn nhớ rằng chúng ta đã từng có những ngày thật đẹp.
              </p>
            </header>

            {/* Stationery Letter Form */}
            <form
              onSubmit={handleSubmit}
              className="space-y-6 rounded-2xl border border-[#D4B478]/35 bg-[#FFF8ED] p-6 text-[#081726] shadow-2xl sm:p-9"
            >
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="sender-name" className="block text-sm font-semibold text-[#081726]">
                    Tên của bạn <span className="text-rose-700">*</span>
                  </label>
                  <input
                    id="sender-name"
                    type="text"
                    required
                    maxLength={120}
                    value={senderName}
                    onChange={(e) => setSenderName(e.target.value)}
                    placeholder="Ví dụ: Minh Anh"
                    className="mt-2 w-full rounded-lg border border-[#081726]/20 bg-white px-4 py-2.5 text-sm text-[#081726] placeholder:text-[#081726]/40 focus:border-[#176B3A] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="relationship" className="block text-sm font-semibold text-[#081726]">
                    Mối quan hệ <span className="text-rose-700">*</span>
                  </label>
                  <select
                    id="relationship"
                    value={relationship}
                    onChange={(e) => setRelationship(e.target.value as Relationship)}
                    className="mt-2 w-full rounded-lg border border-[#081726]/20 bg-white px-4 py-2.5 text-sm text-[#081726] focus:border-[#176B3A] focus:outline-none"
                  >
                    {RELATIONSHIPS.map((rel) => (
                      <option key={rel} value={rel}>
                        {rel}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="wish-message" className="block text-sm font-semibold text-[#081726]">
                    Lời chúc tốt nghiệp <span className="text-rose-700">*</span>
                  </label>
                  <span className="font-mono text-xs text-[#081726]/55 tabular-nums">
                    {message.length}/2000
                  </span>
                </div>
                <textarea
                  id="wish-message"
                  required
                  rows={5}
                  maxLength={2000}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Viết đôi dòng gửi Thạnh trong cột mốc tốt nghiệp..."
                  className="mt-2 w-full rounded-lg border border-[#081726]/20 bg-white px-4 py-3 text-sm leading-relaxed text-[#081726] placeholder:text-[#081726]/40 focus:border-[#176B3A] focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="memory-story" className="block text-sm font-semibold text-[#081726]">
                    Kỷ niệm đáng nhớ cùng mình <span className="font-normal text-[#081726]/60">(không bắt buộc)</span>
                  </label>
                  <span className="font-mono text-xs text-[#081726]/55 tabular-nums">
                    {memoryStory.length}/2000
                  </span>
                </div>
                <textarea
                  id="memory-story"
                  rows={3}
                  maxLength={2000}
                  value={memoryStory}
                  onChange={(e) => setMemoryStory(e.target.value)}
                  placeholder="Một buổi học nhóm, chuyến đi thực tập, hay kỷ niệm ở giảng đường Nông Lâm..."
                  className="mt-2 w-full rounded-lg border border-[#081726]/20 bg-white px-4 py-3 text-sm leading-relaxed text-[#081726] placeholder:text-[#081726]/40 focus:border-[#176B3A] focus:outline-none"
                />
              </div>

              {/* Photo Upload Section */}
              <div ref={uploadSectionRef} className="border-t border-[#081726]/10 pt-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#081726]">
                      Ảnh kỷ niệm đính kèm <span className="font-normal text-[#081726]/60">(tối đa 5 ảnh)</span>
                    </p>
                    <p className="mt-0.5 text-xs text-[#081726]/65">
                      Hỗ trợ JPEG, PNG, WebP · Tối đa 5 MB mỗi ảnh · Tự động xóa thông tin vị trí EXIF
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={previews.length >= MAX_FILES}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-md border border-[#081726]/25 bg-white px-4 py-2 text-xs font-semibold text-[#081726] hover:bg-[#081726]/5 disabled:opacity-50"
                  >
                    <ImagePlus className="h-4 w-4 text-[#176B3A]" />
                    <span>Chọn ảnh ({previews.length}/{MAX_FILES})</span>
                  </button>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={handleSelectFiles}
                    className="hidden"
                  />
                </div>

                {previews.length > 0 && (
                  <div className="mt-4 space-y-4">
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                      <AnimatePresence>
                        {previews.map((item) => (
                          <motion.div
                            key={item.id}
                            layout
                            initial={{ opacity: 0, scale: 0.88 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.82 }}
                            transition={{ duration: 0.22 }}
                            className="group relative aspect-square overflow-hidden rounded-lg border border-[#081726]/15 bg-white p-1"
                          >
                            <img
                              src={item.previewUrl}
                              alt={item.file.name}
                              className="h-full w-full rounded object-cover"
                            />
                            <button
                              type="button"
                              onClick={() => removePreview(item.id)}
                              aria-label={`Xóa ảnh ${item.file.name}`}
                              className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-[#081726]/85 text-[#FFF8ED] transition-colors hover:bg-rose-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </motion.div>
                        ))}
                      </AnimatePresence>
                    </div>

                    <label className="flex items-start gap-2.5 text-xs leading-relaxed text-[#081726]/85 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={consentShareImages}
                        onChange={(e) => setConsentShareImages(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-[#081726]/30 accent-[#176B3A]"
                      />
                      <span>
                        Mình xác nhận có quyền chia sẻ các hình ảnh này và đồng ý để Nguyễn Văn Thạnh lưu giữ trong sổ lưu niệm tốt nghiệp.
                      </span>
                    </label>
                  </div>
                )}
              </div>

              {/* Privacy / Visibility Selector (Default: Private) */}
              <div className="border-t border-[#081726]/10 pt-5">
                <p className="text-sm font-semibold text-[#081726]">Chế độ hiển thị lời chúc</p>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setVisibility('private')}
                    aria-pressed={visibility === 'private'}
                    className={`flex items-start gap-3 rounded-lg border p-3.5 text-left transition-colors ${
                      visibility === 'private'
                        ? 'border-[#081726] bg-[#081726] text-[#FFF8ED]'
                        : 'border-[#081726]/20 bg-white text-[#081726] hover:border-[#081726]/45'
                    }`}
                  >
                    <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#D4B478]" />
                    <div>
                      <div className="text-sm font-semibold">Riêng tư (Mặc định)</div>
                      <div
                        className={`mt-0.5 text-xs ${
                          visibility === 'private' ? 'text-[#FFF8ED]/75' : 'text-[#081726]/65'
                        }`}
                      >
                        Chỉ chủ website (Nguyễn Văn Thạnh) được xem.
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setVisibility('public')}
                    aria-pressed={visibility === 'public'}
                    className={`flex items-start gap-3 rounded-lg border p-3.5 text-left transition-colors ${
                      visibility === 'public'
                        ? 'border-[#176B3A] bg-[#176B3A] text-[#FFF8ED]'
                        : 'border-[#081726]/20 bg-white text-[#081726] hover:border-[#176B3A]/60'
                    }`}
                  >
                    <Users className="mt-0.5 h-4 w-4 shrink-0 text-[#D4B478]" />
                    <div>
                      <div className="text-sm font-semibold">Công khai trên Sổ Lưu Niệm</div>
                      <div
                        className={`mt-0.5 text-xs ${
                          visibility === 'public' ? 'text-[#FFF8ED]/80' : 'text-[#081726]/65'
                        }`}
                      >
                        Hiển thị công khai sau khi Thạnh duyệt.
                      </div>
                    </div>
                  </button>
                </div>
              </div>

              {error && (
                <p role="alert" className="rounded-md bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-800">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-end border-t border-[#081726]/10 pt-5">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md bg-[#081726] px-7 py-3 text-sm font-semibold text-[#FFF8ED] transition-colors hover:bg-[#122A40] disabled:opacity-60 sm:w-auto"
                >
                  <Send className="h-4 w-4 text-[#D4B478]" />
                  <span>{submitting ? 'Đang gửi kỷ niệm...' : 'Gửi kỷ niệm'}</span>
                </button>
              </div>
            </form>
          </motion.section>
        )}
      </main>
    </div>
  );
}
