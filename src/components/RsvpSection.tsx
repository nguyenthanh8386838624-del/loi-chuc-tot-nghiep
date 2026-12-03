import { useState, type FormEvent } from 'react';
import { Check, HelpCircle, XCircle } from 'lucide-react';
import type { InvitationPublic, RsvpStatus } from '../types';

interface RsvpSectionProps {
  invitation: InvitationPublic;
  onUpdated: (updated: InvitationPublic) => void;
}

const OPTIONS: Array<{
  value: Exclude<RsvpStatus, 'pending'>;
  label: string;
  icon: typeof Check;
}> = [
  { value: 'attending', label: 'Mình sẽ đến', icon: Check },
  { value: 'maybe', label: 'Có thể mình sẽ đến', icon: HelpCircle },
  { value: 'declined', label: 'Tiếc quá, mình không thể đến', icon: XCircle },
];

export function RsvpSection({ invitation, onUpdated }: RsvpSectionProps) {
  const [selected, setSelected] = useState<RsvpStatus>(invitation.rsvp_status);
  const [note, setNote] = useState(invitation.rsvp_note || '');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (selected === 'pending') {
      setFeedback({ type: 'error', text: 'Vui lòng chọn một phương án tham dự.' });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/invitations/${encodeURIComponent(invitation.token)}/rsvp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          rsvp_status: selected,
          rsvp_note: note,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Không thể lưu xác nhận.');
      }
      onUpdated(data.invitation);
      setFeedback({
        type: 'success',
        text: 'Đã cập nhật xác nhận tham dự của bạn. Bạn có thể thay đổi bất cứ lúc nào.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Có lỗi xảy ra khi lưu xác nhận.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      id="rsvp-section"
      className="rounded-xl border border-[#D4B478]/30 bg-[#122A40] p-6 sm:p-8"
    >
      <div className="max-w-2xl">
        <p className="text-xs font-medium tracking-[0.18em] text-[#D4B478] uppercase">
          Xác nhận tham dự (RSVP)
        </p>
        <h2 className="mt-2 font-editorial text-2xl font-semibold text-[#FFF8ED] sm:text-3xl">
          {invitation.guest_name}, bạn sẽ đến chung vui chứ?
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#FFF8ED]/75">
          Sự hiện diện của bạn là món quà ý nghĩa nhất trong ngày tốt nghiệp của mình. Nếu lịch trình thay đổi, bạn luôn có thể quay lại link này để cập nhật.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 space-y-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = selected === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setSelected(opt.value)}
                aria-pressed={active}
                className={`flex min-h-[52px] items-center justify-center gap-2 rounded-lg border px-4 py-3 text-sm font-medium transition-colors ${
                  active
                    ? 'border-[#D4B478] bg-[#D4B478] text-[#081726]'
                    : 'border-[#D4B478]/25 bg-[#081726]/50 text-[#FFF8ED] hover:border-[#D4B478]/60'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>

        <div>
          <label htmlFor="rsvp-note" className="block text-sm font-medium text-[#FFF8ED]/85">
            Ghi chú thêm (không bắt buộc)
          </label>
          <textarea
            id="rsvp-note"
            rows={2}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ví dụ: Mình sẽ ghé lúc 11h45 cùng nhóm bạn..."
            className="mt-2 w-full rounded-lg border border-[#D4B478]/25 bg-[#081726] px-4 py-2.5 text-sm text-[#FFF8ED] placeholder:text-[#FFF8ED]/35 focus:border-[#D4B478] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-[#176B3A] px-6 py-2.5 text-sm font-semibold text-[#FFF8ED] transition-colors hover:bg-[#1e8349] disabled:opacity-60"
          >
            {saving
              ? 'Đang lưu...'
              : invitation.responded_at
                ? 'Cập nhật xác nhận'
                : 'Xác nhận tham dự'}
          </button>

          {invitation.responded_at && (
            <p className="text-xs text-[#FFF8ED]/60">
              Đã phản hồi gần nhất: {new Date(invitation.responded_at + 'Z').toLocaleString('vi-VN')}
            </p>
          )}
        </div>

        {feedback && (
          <p
            role="status"
            className={`text-sm ${
              feedback.type === 'success' ? 'text-[#7BE0A0]' : 'text-rose-300'
            }`}
          >
            {feedback.text}
          </p>
        )}
      </form>
    </section>
  );
}
