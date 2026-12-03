import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Archive,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileJson,
  HardDriveUpload,
  Link2,
  LogOut,
  MailCheck,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import type { AdminInvitation, AdminWish, BackupEntry, Relationship, RsvpStatus } from '../types';

type AdminTab = 'overview' | 'invitations' | 'wishes' | 'backup';

interface DashboardStats {
  total_invitations: number;
  attending_count: number;
  maybe_count: number;
  declined_count: number;
  pending_rsvp_count: number;
  total_wishes: number;
  unread_wishes: number;
  public_approved_wishes: number;
  public_pending_wishes: number;
  total_images: number;
}

interface SessionState {
  loading: boolean;
  authenticated: boolean;
  needsSetup: boolean;
  username: string | null;
}

const RSVP_LABELS: Record<RsvpStatus, string> = {
  pending: 'Chưa phản hồi',
  attending: 'Sẽ tham dự',
  maybe: 'Có thể đến',
  declined: 'Không thể đến',
};

const MOD_LABELS: Record<AdminWish['moderation_status'], string> = {
  pending: 'Chờ duyệt',
  approved: 'Đã duyệt công khai',
  hidden: 'Đang ẩn',
};

const RELATIONSHIPS: Array<'' | Relationship> = [
  '',
  'Bạn bè',
  'Gia đình',
  'Anh chị',
  'Em',
  'Thầy cô',
  'Đồng nghiệp',
  'Khác',
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AdminPage() {
  const [session, setSession] = useState<SessionState>({
    loading: true,
    authenticated: false,
    needsSetup: false,
    username: null,
  });

  // Auth form states
  const [authUsername, setAuthUsername] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authConfirmPassword, setAuthConfirmPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // Console state
  const [tab, setTab] = useState<AdminTab>('overview');
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [latestWishes, setLatestWishes] = useState<Array<{
    id: number;
    sender_name: string;
    relationship: string;
    message: string;
    visibility: string;
    moderation_status: string;
    is_read: number;
    created_at: string;
  }>>([]);

  // Invitations state
  const [invitations, setInvitations] = useState<AdminInvitation[]>([]);
  const [newGuestName, setNewGuestName] = useState('');
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [qrPreview, setQrPreview] = useState<AdminInvitation | null>(null);

  // Wishes state
  const [wishes, setWishes] = useState<AdminWish[]>([]);
  const [wishQuery, setWishQuery] = useState('');
  const [wishVisibility, setWishVisibility] = useState<'' | 'public' | 'private'>('');
  const [wishMod, setWishMod] = useState<'' | 'pending' | 'approved' | 'hidden'>('');
  const [wishRel, setWishRel] = useState<'' | Relationship>('');
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [onlyFavorite, setOnlyFavorite] = useState(false);

  // Backups & Restore state
  const [backups, setBackups] = useState<BackupEntry[]>([]);
  const [backupDir, setBackupDir] = useState('');
  const [retentionDays, setRetentionDays] = useState(30);
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [restoreFile, setRestoreFile] = useState<File | null>(null);
  const [restoreFilename, setRestoreFilename] = useState<string | null>(null);
  const [restoreConfirmInput, setRestoreConfirmInput] = useState('');
  const [restoring, setRestoring] = useState(false);

  // Confirmation dialog & toast banner
  const [confirmDelete, setConfirmDelete] = useState<{
    type: 'wish' | 'invitation';
    id: number;
    label: string;
  } | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const notify = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 5000);
  };

  const checkSession = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/session');
      const data = await res.json();
      setSession({
        loading: false,
        authenticated: Boolean(data.authenticated),
        needsSetup: Boolean(data.needsSetup),
        username: data.username || null,
      });
    } catch {
      setSession({ loading: false, authenticated: false, needsSetup: false, username: null });
    }
  }, []);

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  const loadDashboard = useCallback(async () => {
    const res = await fetch('/api/admin/dashboard');
    if (res.status === 401) {
      setSession((s) => ({ ...s, authenticated: false }));
      return;
    }
    const data = await res.json();
    if (res.ok) {
      setStats(data.stats);
      setLatestWishes(data.latestWishes || []);
    }
  }, []);

  const loadInvitations = useCallback(async () => {
    const res = await fetch('/api/admin/invitations');
    if (!res.ok) return;
    const data = await res.json();
    setInvitations(data.invitations || []);
  }, []);

  const loadWishes = useCallback(async () => {
    const params = new URLSearchParams();
    if (wishQuery.trim()) params.set('q', wishQuery.trim());
    if (wishVisibility) params.set('visibility', wishVisibility);
    if (wishMod) params.set('moderation_status', wishMod);
    if (wishRel) params.set('relationship', wishRel);
    if (onlyUnread) params.set('unread', '1');
    if (onlyFavorite) params.set('favorite', '1');

    const res = await fetch(`/api/admin/wishes?${params.toString()}`);
    if (!res.ok) return;
    const data = await res.json();
    setWishes(data.wishes || []);
  }, [wishQuery, wishVisibility, wishMod, wishRel, onlyUnread, onlyFavorite]);

  const loadBackups = useCallback(async () => {
    const res = await fetch('/api/admin/backups');
    if (!res.ok) return;
    const data = await res.json();
    setBackups(data.backups || []);
    setBackupDir(data.backupDir || '');
    setRetentionDays(Number(data.retentionDays || 30));
  }, []);

  useEffect(() => {
    if (!session.authenticated) return;
    void loadDashboard();
    void loadInvitations();
    void loadBackups();
  }, [session.authenticated, loadDashboard, loadInvitations, loadBackups]);

  useEffect(() => {
    if (!session.authenticated) return;
    void loadWishes();
  }, [session.authenticated, loadWishes]);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (session.needsSetup && authPassword !== authConfirmPassword) {
      setAuthError('Mật khẩu xác nhận không khớp.');
      return;
    }

    setAuthBusy(true);
    try {
      const endpoint = session.needsSetup ? '/api/admin/setup' : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          username: authUsername.trim(),
          password: authPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Đăng nhập thất bại.');
      }
      setAuthPassword('');
      setAuthConfirmPassword('');
      setSession({
        loading: false,
        authenticated: true,
        needsSetup: false,
        username: data.username,
      });
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Có lỗi xảy ra.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/admin/logout', {
      method: 'POST',
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    });
    setSession((s) => ({ ...s, authenticated: false, username: null }));
  };

  const handleCreateInvitation = async (e: FormEvent) => {
    e.preventDefault();
    if (!newGuestName.trim() || creatingInvite) return;
    setCreatingInvite(true);
    try {
      const res = await fetch('/api/admin/invitations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ guest_name: newGuestName.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể tạo thiệp mời.');
      setNewGuestName('');
      setInvitations((prev) => [data.invitation, ...prev]);
      void loadDashboard();
      notify('success', `Đã tạo link mời riêng cho ${data.invitation.guest_name}.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Lỗi tạo link.');
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleCopyInviteUrl = async (inv: AdminInvitation) => {
    const fullUrl = `${window.location.origin}/invite/${inv.token}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedId(inv.id);
      window.setTimeout(() => setCopiedId((curr) => (curr === inv.id ? null : curr)), 2000);
    } catch {
      notify('error', 'Không thể sao chép tự động. Vui lòng chọn link trực tiếp.');
    }
  };

  const handleToggleRevoke = async (inv: AdminInvitation) => {
    const res = await fetch(`/api/admin/invitations/${inv.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({ revoked: !inv.revoked_at }),
    });
    if (res.ok) {
      await loadInvitations();
      await loadDashboard();
      notify('success', inv.revoked_at ? 'Đã khôi phục link mời.' : 'Đã thu hồi link mời.');
    }
  };

  const handlePatchWish = async (
    id: number,
    patch: Partial<{
      is_read: boolean;
      is_favorite: boolean;
      moderation_status: 'pending' | 'approved' | 'hidden';
      visibility: 'private' | 'public';
    }>
  ) => {
    const res = await fetch(`/api/admin/wishes/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      await loadWishes();
      await loadDashboard();
    } else {
      const data = await res.json().catch(() => ({}));
      notify('error', data.error || 'Không thể cập nhật lời chúc.');
    }
  };

  const executeConfirmedDelete = async () => {
    if (!confirmDelete) return;
    const { type, id } = confirmDelete;
    const url = type === 'wish' ? `/api/admin/wishes/${id}` : `/api/admin/invitations/${id}`;
    const res = await fetch(url, {
      method: 'DELETE',
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    });
    setConfirmDelete(null);
    if (res.ok) {
      if (type === 'wish') {
        await loadWishes();
      } else {
        await loadInvitations();
      }
      await loadDashboard();
      notify('success', 'Đã xóa dữ liệu.');
    } else {
      notify('error', 'Xóa dữ liệu thất bại.');
    }
  };

  const handleCreateBackup = async () => {
    setCreatingBackup(true);
    try {
      const res = await fetch('/api/admin/backup', {
        method: 'POST',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Sao lưu thất bại.');
      setBackups(data.backups || []);
      notify('success', `Đã tạo bản sao lưu nhất quán: ${data.backup.filename}`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Lỗi sao lưu.');
    } finally {
      setCreatingBackup(false);
    }
  };

  const handleRestoreSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (restoreConfirmInput.trim() !== 'RESTORE_CONFIRM') {
      notify('error', 'Vui lòng nhập chính xác cụm từ RESTORE_CONFIRM để xác nhận.');
      return;
    }
    if (!restoreFile && !restoreFilename) {
      notify('error', 'Vui lòng chọn file ZIP sao lưu hoặc một bản sao lưu trên máy chủ.');
      return;
    }

    setRestoring(true);
    try {
      const formData = new FormData();
      formData.append('confirm', 'RESTORE_CONFIRM');
      if (restoreFile) {
        formData.append('backup_zip', restoreFile);
      } else if (restoreFilename) {
        formData.append('filename', restoreFilename);
      }

      const res = await fetch('/api/admin/restore', {
        method: 'POST',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Khôi phục thất bại.');

      setRestoreFile(null);
      setRestoreFilename(null);
      setRestoreConfirmInput('');
      await Promise.all([loadDashboard(), loadInvitations(), loadWishes(), loadBackups()]);
      notify(
        'success',
        `Khôi phục thành công (${data.restoredWishes} lời chúc, ${data.restoredImages} ảnh). Bản sao lưu an toàn trước khi khôi phục: ${data.preRestoreBackup}`
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Khôi phục thất bại.');
    } finally {
      setRestoring(false);
    }
  };

  if (session.loading) {
    return (
      <div className="min-h-screen bg-[#081726] text-[#FFF8ED]">
        <Navbar />
        <main className="flex min-h-[70vh] items-center justify-center text-sm text-[#FFF8ED]/70">
          Đang kiểm tra phiên quản trị...
        </main>
      </div>
    );
  }

  if (!session.authenticated) {
    return (
      <div className="min-h-screen bg-[#081726] text-[#FFF8ED]">
        <Navbar />
        <main className="mx-auto flex min-h-[calc(100vh-72px)] max-w-md flex-col justify-center px-4 py-12">
          <div className="rounded-2xl border border-[#D4B478]/35 bg-[#122A40] p-7 shadow-2xl sm:p-9">
            <div className="flex items-center gap-3">
              <ShieldCheck className="h-6 w-6 text-[#D4B478]" />
              <p className="text-xs font-semibold tracking-[0.18em] text-[#D4B478] uppercase">
                {session.needsSetup ? 'Thiết lập quản trị lần đầu' : 'Cổng quản trị cá nhân'}
              </p>
            </div>

            <h1 className="mt-3 font-editorial text-3xl font-semibold text-[#FFF8ED]">
              {session.needsSetup ? 'Tạo tài khoản chủ website' : 'Đăng nhập quản trị'}
            </h1>
            <p className="mt-2 text-sm text-[#FFF8ED]/75">
              {session.needsSetup
                ? 'Chưa có tài khoản quản trị trong cơ sở dữ liệu. Hãy tạo tài khoản đầu tiên để quản lý thiệp mời, duyệt lời chúc và sao lưu kỷ niệm.'
                : 'Đăng nhập để quản lý khách mời, đọc lời chúc riêng tư, duyệt sổ lưu niệm và sao lưu dữ liệu.'}
            </p>

            <form onSubmit={handleAuthSubmit} className="mt-6 space-y-4">
              <div>
                <label htmlFor="admin-user" className="block text-xs font-semibold text-[#FFF8ED]/85">
                  Tên đăng nhập
                </label>
                <input
                  id="admin-user"
                  type="text"
                  required
                  autoComplete="username"
                  value={authUsername}
                  onChange={(e) => setAuthUsername(e.target.value)}
                  placeholder="nguyenvanthanh"
                  className="mt-1.5 w-full rounded-lg border border-[#D4B478]/25 bg-[#081726] px-4 py-2.5 text-sm text-[#FFF8ED] focus:border-[#D4B478] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="admin-pass" className="block text-xs font-semibold text-[#FFF8ED]/85">
                  Mật khẩu
                </label>
                <input
                  id="admin-pass"
                  type="password"
                  required
                  minLength={session.needsSetup ? 8 : 1}
                  autoComplete={session.needsSetup ? 'new-password' : 'current-password'}
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[#D4B478]/25 bg-[#081726] px-4 py-2.5 text-sm text-[#FFF8ED] focus:border-[#D4B478] focus:outline-none"
                />
              </div>

              {session.needsSetup && (
                <div>
                  <label htmlFor="admin-pass-confirm" className="block text-xs font-semibold text-[#FFF8ED]/85">
                    Nhập lại mật khẩu
                  </label>
                  <input
                    id="admin-pass-confirm"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={authConfirmPassword}
                    onChange={(e) => setAuthConfirmPassword(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[#D4B478]/25 bg-[#081726] px-4 py-2.5 text-sm text-[#FFF8ED] focus:border-[#D4B478] focus:outline-none"
                  />
                </div>
              )}

              {authError && (
                <p role="alert" className="rounded-md bg-rose-950/60 px-3 py-2 text-xs text-rose-200">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="inline-flex min-h-[46px] w-full items-center justify-center rounded-md bg-[#D4B478] px-5 py-2.5 text-sm font-semibold text-[#081726] hover:bg-[#e5c991] disabled:opacity-60"
              >
                {authBusy
                  ? 'Đang xử lý...'
                  : session.needsSetup
                    ? 'Kích hoạt tài khoản quản trị'
                    : 'Đăng nhập'}
              </button>
            </form>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#081726] text-[#FFF8ED]">
      <Navbar />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {/* Console Header & Tabs */}
        <header className="flex flex-col justify-between gap-4 border-b border-[#D4B478]/20 pb-6 md:flex-row md:items-center">
          <div>
            <p className="text-xs font-medium tracking-[0.18em] text-[#D4B478] uppercase">
              Quản trị Sổ Lưu Niệm · {session.username}
            </p>
            <h1 className="mt-1 font-editorial text-3xl font-semibold text-[#FFF8ED] sm:text-4xl">
              Bảng Điều Khiển Kỷ Niệm 2026
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                void loadDashboard();
                void loadInvitations();
                void loadWishes();
                void loadBackups();
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[#D4B478]/30 px-3.5 py-2 text-xs font-medium text-[#FFF8ED] hover:border-[#D4B478]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Làm mới</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-rose-400/35 px-3.5 py-2 text-xs font-medium text-rose-200 hover:bg-rose-950/40"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Đăng xuất</span>
            </button>
          </div>
        </header>

        {toast && (
          <div
            role="status"
            className={`mt-5 flex items-center justify-between gap-4 rounded-lg border px-4 py-3 text-sm ${
              toast.type === 'success'
                ? 'border-[#176B3A] bg-[#176B3A]/20 text-[#FFF8ED]'
                : 'border-rose-400/40 bg-rose-950/50 text-rose-200'
            }`}
          >
            <span>{toast.text}</span>
            <button type="button" onClick={() => setToast(null)} aria-label="Đóng thông báo">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Segmented Navigation Tabs */}
        <div
          role="tablist"
          aria-label="Khu vực quản trị"
          className="mt-6 flex flex-wrap gap-1.5 rounded-lg bg-[#122A40] p-1.5"
        >
          {(
            [
              ['overview', 'Tổng quan'],
              ['invitations', 'Khách mời & RSVP'],
              ['wishes', 'Lời chúc & Ảnh'],
              ['backup', 'Xuất & Sao lưu'],
            ] as Array<[AdminTab, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`min-h-[40px] flex-1 rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap sm:flex-none ${
                tab === key
                  ? 'bg-[#D4B478] text-[#081726]'
                  : 'text-[#FFF8ED]/75 hover:text-[#FFF8ED]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* TAB 1: OVERVIEW */}
        {tab === 'overview' && stats && (
          <motion.section
            key="tab-overview"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="mt-8 space-y-8"
          >
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
              {[
                { label: 'Tổng khách mời', value: stats.total_invitations },
                { label: 'Xác nhận sẽ đến', value: stats.attending_count },
                { label: 'Tổng lời chúc', value: stats.total_wishes },
                { label: 'Ảnh kỷ niệm', value: stats.total_images },
                { label: 'Lời chúc chưa đọc', value: stats.unread_wishes },
              ].map((kpi, idx) => (
                <motion.div
                  key={kpi.label}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: idx * 0.04 }}
                  className="rounded-xl border border-[#D4B478]/25 bg-[#122A40] p-5"
                >
                  <p className="text-xs text-[#FFF8ED]/65">{kpi.label}</p>
                  <p className="mt-2 font-mono text-3xl font-semibold text-[#D4B478] tabular-nums">
                    {kpi.value}
                  </p>
                </motion.div>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="rounded-xl border border-[#D4B478]/25 bg-[#122A40] p-6 lg:col-span-5">
                <h2 className="font-editorial text-2xl font-semibold text-[#FFF8ED]">
                  Tổng hợp RSVP
                </h2>
                <dl className="mt-4 divide-y divide-[#D4B478]/15 text-sm">
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-[#FFF8ED]/75">Mình sẽ đến</dt>
                    <dd className="font-mono font-semibold text-[#7BE0A0] tabular-nums">
                      {stats.attending_count}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-[#FFF8ED]/75">Có thể sẽ đến</dt>
                    <dd className="font-mono font-semibold text-[#D4B478] tabular-nums">
                      {stats.maybe_count}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-[#FFF8ED]/75">Không thể đến</dt>
                    <dd className="font-mono font-semibold text-rose-300 tabular-nums">
                      {stats.declined_count}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-[#FFF8ED]/75">Chưa phản hồi</dt>
                    <dd className="font-mono font-semibold text-[#FFF8ED]/70 tabular-nums">
                      {stats.pending_rsvp_count}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-xl border border-[#D4B478]/25 bg-[#122A40] p-6 lg:col-span-7">
                <div className="flex items-center justify-between">
                  <h2 className="font-editorial text-2xl font-semibold text-[#FFF8ED]">
                    Lời chúc mới nhất
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTab('wishes')}
                    className="text-xs font-medium text-[#D4B478] hover:underline"
                  >
                    Quản lý tất cả
                  </button>
                </div>

                {latestWishes.length === 0 ? (
                  <p className="mt-6 text-sm text-[#FFF8ED]/60">Chưa có lời chúc nào.</p>
                ) : (
                  <ul className="mt-4 divide-y divide-[#D4B478]/15">
                    {latestWishes.map((w) => (
                      <li key={w.id} className="py-3">
                        <div className="flex items-center justify-between gap-2 text-xs text-[#FFF8ED]/65">
                          <span>
                            <strong className="text-[#FFF8ED]">{w.sender_name}</strong> · {w.relationship} ·{' '}
                            {w.visibility === 'public' ? 'Công khai' : 'Riêng tư'}
                          </span>
                          <span className="font-mono tabular-nums">
                            {new Date(w.created_at + 'Z').toLocaleDateString('vi-VN')}
                          </span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-sm text-[#FFF8ED]/85">{w.message}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </motion.section>
        )}

        {/* TAB 2: INVITATIONS & RSVP */}
        {tab === 'invitations' && (
          <motion.section
            key="tab-invitations"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="mt-8 space-y-6"
          >
            <div className="rounded-xl border border-[#D4B478]/25 bg-[#122A40] p-6">
              <h2 className="font-editorial text-2xl font-semibold text-[#FFF8ED]">
                Tạo link thiệp mời cá nhân hóa
              </h2>
              <p className="mt-1 text-xs text-[#FFF8ED]/70">
                Mỗi link sử dụng token ngẫu nhiên bảo mật, tự động tạo QR Code và cho phép khách mời xác nhận tham dự.
              </p>

              <form onSubmit={handleCreateInvitation} className="mt-4 flex flex-col gap-3 sm:flex-row">
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={newGuestName}
                  onChange={(e) => setNewGuestName(e.target.value)}
                  placeholder="Nhập tên khách mời (ví dụ: Minh Anh, Thầy Hùng...)"
                  className="flex-1 rounded-lg border border-[#D4B478]/25 bg-[#081726] px-4 py-2.5 text-sm text-[#FFF8ED] placeholder:text-[#FFF8ED]/40 focus:border-[#D4B478] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={creatingInvite}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-[#D4B478] px-5 py-2.5 text-sm font-semibold text-[#081726] hover:bg-[#e5c991] disabled:opacity-60 whitespace-nowrap"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>{creatingInvite ? 'Đang tạo...' : 'Tạo link & QR'}</span>
                </button>
              </form>
            </div>

            <div className="flex items-center justify-between">
              <p className="text-sm text-[#FFF8ED]/75 tabular-nums">
                Tổng cộng {invitations.length} thiệp mời
              </p>
              <a
                href="/api/admin/export?type=rsvp_csv"
                className="inline-flex min-h-[40px] items-center gap-2 rounded-md border border-[#D4B478]/40 px-4 py-2 text-xs font-semibold text-[#D4B478] hover:bg-[#D4B478]/10"
              >
                <FileSpreadsheet className="h-4 w-4" />
                <span>Xuất danh sách RSVP (CSV)</span>
              </a>
            </div>

            {invitations.length === 0 ? (
              <div className="rounded-xl border border-[#D4B478]/20 bg-[#122A40]/50 p-10 text-center text-sm text-[#FFF8ED]/65">
                Chưa có thiệp mời cá nhân hóa nào. Hãy tạo link đầu tiên ở phía trên.
              </div>
            ) : (
              <div className="space-y-3">
                {invitations.map((inv) => (
                  <div
                    key={inv.id}
                    className="flex flex-col justify-between gap-4 rounded-xl border border-[#D4B478]/25 bg-[#122A40] p-4 sm:flex-row sm:items-center sm:p-5"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold text-base text-[#FFF8ED]">{inv.guest_name}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            inv.rsvp_status === 'attending'
                              ? 'text-[#7BE0A0]'
                              : inv.rsvp_status === 'maybe'
                                ? 'text-[#D4B478]'
                                : inv.rsvp_status === 'declined'
                                  ? 'text-rose-300'
                                  : 'text-[#FFF8ED]/60'
                          }
                        >
                          {RSVP_LABELS[inv.rsvp_status]}
                        </span>
                        {inv.revoked_at && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-rose-300">Đã thu hồi</span>
                          </>
                        )}
                      </div>

                      <p className="truncate font-mono text-xs text-[#FFF8ED]/55">
                        /invite/{inv.token}
                      </p>

                      {inv.rsvp_note && (
                        <p className="text-xs italic text-[#FFF8ED]/80">Ghi chú: “{inv.rsvp_note}”</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleCopyInviteUrl(inv)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[#D4B478]/35 px-3 py-1.5 text-xs font-medium text-[#FFF8ED] hover:border-[#D4B478]"
                      >
                        {copiedId === inv.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[#7BE0A0]" />
                            <span>Đã chép</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5 text-[#D4B478]" />
                            <span>Sao chép link</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => setQrPreview(inv)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[#D4B478]/35 px-3 py-1.5 text-xs font-medium text-[#FFF8ED] hover:border-[#D4B478]"
                      >
                        <QrCode className="h-3.5 w-3.5 text-[#D4B478]" />
                        <span>QR Code</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleToggleRevoke(inv)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[#D4B478]/25 px-3 py-1.5 text-xs font-medium text-[#FFF8ED]/80 hover:border-[#D4B478]"
                      >
                        <Link2 className="h-3.5 w-3.5" />
                        <span>{inv.revoked_at ? 'Khôi phục' : 'Thu hồi'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDelete({
                            type: 'invitation',
                            id: inv.id,
                            label: `thiệp mời của ${inv.guest_name}`,
                          })
                        }
                        aria-label={`Xóa thiệp mời ${inv.guest_name}`}
                        className="inline-flex min-h-[40px] items-center justify-center rounded-md border border-rose-400/30 px-3 py-1.5 text-xs text-rose-200 hover:bg-rose-950/50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </motion.section>
        )}

        {/* TAB 3: WISHES & PHOTOS MODERATION */}
        {tab === 'wishes' && (
          <motion.section
            key="tab-wishes"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="mt-8 space-y-6"
          >
            <div className="rounded-xl border border-[#D4B478]/25 bg-[#122A40] p-5">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
                <div className="relative md:col-span-2">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#FFF8ED]/45" />
                  <input
                    type="search"
                    value={wishQuery}
                    onChange={(e) => setWishQuery(e.target.value)}
                    placeholder="Tìm theo tên người gửi hoặc nội dung..."
                    className="w-full rounded-lg border border-[#D4B478]/25 bg-[#081726] py-2.5 pl-9 pr-4 text-sm text-[#FFF8ED] placeholder:text-[#FFF8ED]/40 focus:border-[#D4B478] focus:outline-none"
                  />
                </div>

                <select
                  aria-label="Lọc theo chế độ hiển thị"
                  value={wishVisibility}
                  onChange={(e) => setWishVisibility(e.target.value as '' | 'public' | 'private')}
                  className="rounded-lg border border-[#D4B478]/25 bg-[#081726] px-3 py-2.5 text-sm text-[#FFF8ED] focus:border-[#D4B478] focus:outline-none"
                >
                  <option value="">Tất cả chế độ</option>
                  <option value="public">Công khai</option>
                  <option value="private">Riêng tư</option>
                </select>

                <select
                  aria-label="Lọc theo kiểm duyệt"
                  value={wishMod}
                  onChange={(e) => setWishMod(e.target.value as '' | 'pending' | 'approved' | 'hidden')}
                  className="rounded-lg border border-[#D4B478]/25 bg-[#081726] px-3 py-2.5 text-sm text-[#FFF8ED] focus:border-[#D4B478] focus:outline-none"
                >
                  <option value="">Tất cả trạng thái duyệt</option>
                  <option value="pending">Chờ duyệt</option>
                  <option value="approved">Đã duyệt</option>
                  <option value="hidden">Đang ẩn</option>
                </select>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-3">
                <select
                  aria-label="Lọc theo mối quan hệ"
                  value={wishRel}
                  onChange={(e) => setWishRel(e.target.value as '' | Relationship)}
                  className="rounded-lg border border-[#D4B478]/25 bg-[#081726] px-3 py-2 text-xs text-[#FFF8ED] focus:border-[#D4B478] focus:outline-none"
                >
                  {RELATIONSHIPS.map((r) => (
                    <option key={r || 'all'} value={r}>
                      {r || 'Tất cả mối quan hệ'}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => setOnlyUnread((v) => !v)}
                  aria-pressed={onlyUnread}
                  className={`min-h-[36px] rounded-md border px-3 py-1.5 text-xs font-medium ${
                    onlyUnread
                      ? 'border-[#D4B478] bg-[#D4B478] text-[#081726]'
                      : 'border-[#D4B478]/25 text-[#FFF8ED]/80'
                  }`}
                >
                  Chưa đọc
                </button>

                <button
                  type="button"
                  onClick={() => setOnlyFavorite((v) => !v)}
                  aria-pressed={onlyFavorite}
                  className={`min-h-[36px] rounded-md border px-3 py-1.5 text-xs font-medium ${
                    onlyFavorite
                      ? 'border-[#D4B478] bg-[#D4B478] text-[#081726]'
                      : 'border-[#D4B478]/25 text-[#FFF8ED]/80'
                  }`}
                >
                  Yêu thích
                </button>
              </div>
            </div>

            {wishes.length === 0 ? (
              <div className="rounded-xl border border-[#D4B478]/20 bg-[#122A40]/50 p-10 text-center text-sm text-[#FFF8ED]/65">
                Không tìm thấy lời chúc nào phù hợp bộ lọc.
              </div>
            ) : (
              <div className="space-y-4">
                {wishes.map((w) => (
                  <article
                    key={w.id}
                    className="rounded-xl border border-[#D4B478]/25 bg-[#122A40] p-5"
                  >
                    <div className="flex flex-col justify-between gap-4 border-b border-[#D4B478]/15 pb-4 sm:flex-row sm:items-start">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#FFF8ED]/70">
                          <span className="font-semibold text-base text-[#FFF8ED]">{w.sender_name}</span>
                          <span aria-hidden="true">·</span>
                          <span>{w.relationship}</span>
                          <span aria-hidden="true">·</span>
                          <span>{w.visibility === 'public' ? 'Công khai' : 'Riêng tư'}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              w.moderation_status === 'approved'
                                ? 'text-[#7BE0A0]'
                                : w.moderation_status === 'hidden'
                                  ? 'text-rose-300'
                                  : 'text-[#D4B478]'
                            }
                          >
                            {MOD_LABELS[w.moderation_status]}
                          </span>
                          <span aria-hidden="true">·</span>
                          <time className="font-mono tabular-nums">
                            {new Date(w.created_at + 'Z').toLocaleString('vi-VN')}
                          </time>
                        </div>
                        {!w.is_read && (
                          <p className="mt-1 text-xs font-semibold text-[#D4B478]">Chưa đọc</p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handlePatchWish(w.id, { is_read: !w.is_read })}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[#D4B478]/30 px-3 py-1.5 text-xs font-medium text-[#FFF8ED] hover:border-[#D4B478]"
                        >
                          <MailCheck className="h-3.5 w-3.5 text-[#D4B478]" />
                          <span>{w.is_read ? 'Đánh dấu chưa đọc' : 'Đã đọc'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handlePatchWish(w.id, { is_favorite: !w.is_favorite })}
                          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium ${
                            w.is_favorite
                              ? 'border-[#D4B478] bg-[#D4B478]/15 text-[#D4B478]'
                              : 'border-[#D4B478]/30 text-[#FFF8ED]'
                          }`}
                        >
                          <Star className={`h-3.5 w-3.5 ${w.is_favorite ? 'fill-[#D4B478]' : ''}`} />
                          <span>Yêu thích</span>
                        </button>

                        {w.visibility === 'public' && (
                          <>
                            {w.moderation_status !== 'approved' ? (
                              <button
                                type="button"
                                onClick={() =>
                                  void handlePatchWish(w.id, { moderation_status: 'approved', is_read: true })
                                }
                                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md bg-[#176B3A] px-3 py-1.5 text-xs font-semibold text-[#FFF8ED] hover:bg-[#1e8349]"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                <span>Duyệt công khai</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void handlePatchWish(w.id, { moderation_status: 'hidden' })}
                                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[#D4B478]/30 px-3 py-1.5 text-xs font-medium text-[#FFF8ED]"
                              >
                                <EyeOff className="h-3.5 w-3.5" />
                                <span>Ẩn khỏi Sổ</span>
                              </button>
                            )}
                          </>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDelete({
                              type: 'wish',
                              id: w.id,
                              label: `lời chúc của ${w.sender_name}`,
                            })
                          }
                          aria-label={`Xóa lời chúc của ${w.sender_name}`}
                          className="inline-flex min-h-[38px] items-center justify-center rounded-md border border-rose-400/30 px-3 py-1.5 text-xs text-rose-200 hover:bg-rose-950/50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-4 space-y-3">
                      <p className="whitespace-pre-line text-sm leading-relaxed text-[#FFF8ED]/95">
                        {w.message}
                      </p>
                      {w.memory_story && (
                        <div className="rounded-lg bg-[#081726]/60 p-3.5 text-xs leading-relaxed text-[#FFF8ED]/80">
                          <span className="font-semibold text-[#D4B478]">Kỷ niệm: </span>
                          {w.memory_story}
                        </div>
                      )}
                    </div>

                    {w.images.length > 0 && (
                      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
                        {w.images.map((img) => (
                          <div
                            key={img.id}
                            className="overflow-hidden rounded-lg border border-[#D4B478]/25 bg-[#081726]"
                          >
                            <a href={img.url} target="_blank" rel="noopener noreferrer" className="block aspect-square">
                              <img
                                src={img.thumbnail_url}
                                alt={img.original_filename || 'Ảnh kỷ niệm'}
                                className="h-full w-full object-cover"
                              />
                            </a>
                            <a
                              href={img.download_url}
                              className="flex items-center justify-center gap-1 border-t border-[#D4B478]/15 py-1.5 text-[11px] font-medium text-[#D4B478] hover:bg-[#D4B478]/10"
                            >
                              <Download className="h-3 w-3" />
                              <span>Tải ảnh gốc</span>
                            </a>
                          </div>
                        ))}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </motion.section>
        )}

        {/* TAB 4: EXPORT, BACKUP & RESTORE */}
        {tab === 'backup' && (
          <motion.section
            key="tab-backup"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="mt-8 space-y-8"
          >
            {/* Exports */}
            <div className="rounded-xl border border-[#D4B478]/25 bg-[#122A40] p-6">
              <h2 className="font-editorial text-2xl font-semibold text-[#FFF8ED]">
                Xuất dữ liệu &amp; Tải toàn bộ kỷ niệm
              </h2>
              <p className="mt-1 text-xs text-[#FFF8ED]/70">
                Tải về dữ liệu sạch phục vụ lưu trữ dài hạn, mở trên Excel (UTF-8 BOM) hoặc xem offline.
              </p>
              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <a
                  href="/api/admin/export?type=rsvp_csv"
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-md border border-[#D4B478]/35 px-4 py-2.5 text-xs font-semibold text-[#FFF8ED] hover:border-[#D4B478]"
                >
                  <FileSpreadsheet className="h-4 w-4 text-[#D4B478]" />
                  <span>Xuất RSVP (CSV)</span>
                </a>
                <a
                  href="/api/admin/export?type=wishes_csv"
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-md border border-[#D4B478]/35 px-4 py-2.5 text-xs font-semibold text-[#FFF8ED] hover:border-[#D4B478]"
                >
                  <FileSpreadsheet className="h-4 w-4 text-[#D4B478]" />
                  <span>Xuất Lời chúc (CSV)</span>
                </a>
                <a
                  href="/api/admin/export?type=wishes_json"
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-md border border-[#D4B478]/35 px-4 py-2.5 text-xs font-semibold text-[#FFF8ED] hover:border-[#D4B478]"
                >
                  <FileJson className="h-4 w-4 text-[#D4B478]" />
                  <span>Xuất Lời chúc (JSON)</span>
                </a>
                <a
                  href="/api/admin/export?type=memories_zip"
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-md bg-[#176B3A] px-4 py-2.5 text-xs font-semibold text-[#FFF8ED] hover:bg-[#1e8349]"
                >
                  <Archive className="h-4 w-4" />
                  <span>Tải toàn bộ Kỷ niệm (ZIP)</span>
                </a>
              </div>
            </div>

            {/* Consistent SQLite Backup API */}
            <div className="rounded-xl border border-[#D4B478]/25 bg-[#122A40] p-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <h2 className="font-editorial text-2xl font-semibold text-[#FFF8ED]">
                    Sao lưu SQLite &amp; Kho ảnh (Backup API)
                  </h2>
                  <p className="mt-1 text-xs text-[#FFF8ED]/70">
                    Hệ thống tự động sao lưu hằng ngày và giữ tối thiểu{' '}
                    <span className="font-mono font-semibold text-[#D4B478] tabular-nums">
                      {retentionDays}
                    </span>{' '}
                    bản sao lưu tại <span className="font-mono text-[#FFF8ED]/90">{backupDir}</span>.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void handleCreateBackup()}
                  disabled={creatingBackup}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-[#D4B478] px-5 py-2.5 text-xs font-semibold text-[#081726] hover:bg-[#e5c991] disabled:opacity-60 whitespace-nowrap"
                >
                  <Archive className="h-4 w-4" />
                  <span>{creatingBackup ? 'Đang sao lưu...' : 'Tạo bản sao lưu ngay'}</span>
                </button>
              </div>

              {backups.length === 0 ? (
                <p className="mt-6 text-sm text-[#FFF8ED]/60">Chưa có bản sao lưu nào.</p>
              ) : (
                <div className="mt-5 divide-y divide-[#D4B478]/15 border-t border-[#D4B478]/15">
                  {backups.map((b) => (
                    <div
                      key={b.filename}
                      className="flex flex-col justify-between gap-3 py-3 sm:flex-row sm:items-center"
                    >
                      <div>
                        <p className="font-mono text-xs font-medium text-[#FFF8ED]">{b.filename}</p>
                        <p className="mt-0.5 text-xs text-[#FFF8ED]/65 tabular-nums">
                          {formatBytes(b.sizeBytes)} · {new Date(b.createdAt).toLocaleString('vi-VN')} ·{' '}
                          {b.isDaily ? 'Sao lưu tự động hằng ngày' : 'Sao lưu thủ công'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <a
                          href={`/api/admin/backups/${encodeURIComponent(b.filename)}/download`}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[#D4B478]/35 px-3 py-1.5 text-xs font-medium text-[#D4B478] hover:bg-[#D4B478]/10"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Tải về ZIP</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            setRestoreFile(null);
                            setRestoreFilename(b.filename);
                          }}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[#D4B478]/25 px-3 py-1.5 text-xs font-medium text-[#FFF8ED]/85 hover:border-[#D4B478]"
                        >
                          Chọn khôi phục
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Safe Restore Form */}
            <div className="rounded-xl border border-amber-400/35 bg-[#122A40] p-6">
              <h2 className="font-editorial text-2xl font-semibold text-[#FFF8ED]">
                Khôi phục cơ sở dữ liệu &amp; hình ảnh
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#FFF8ED]/75">
                Trước khi ghi đè dữ liệu hiện tại, hệ thống luôn kiểm tra toàn vẹn SQLite (PRAGMA integrity_check) và tự động tạo một bản sao lưu an toàn (pre-restore).
              </p>

              <form onSubmit={handleRestoreSubmit} className="mt-5 space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="restore-zip" className="block text-xs font-semibold text-[#FFF8ED]/85">
                      Tải lên file sao lưu (.zip) từ máy tính
                    </label>
                    <input
                      id="restore-zip"
                      type="file"
                      accept=".zip,application/zip"
                      onChange={(e) => {
                        setRestoreFile(e.target.files?.[0] || null);
                        setRestoreFilename(null);
                      }}
                      className="mt-1.5 block w-full text-xs text-[#FFF8ED]/80 file:mr-3 file:rounded-md file:border-0 file:bg-[#D4B478] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[#081726]"
                    />
                  </div>

                  <div>
                    <label htmlFor="restore-confirm" className="block text-xs font-semibold text-[#FFF8ED]/85">
                      Nhập <span className="font-mono text-[#D4B478]">RESTORE_CONFIRM</span> để xác nhận
                    </label>
                    <input
                      id="restore-confirm"
                      type="text"
                      value={restoreConfirmInput}
                      onChange={(e) => setRestoreConfirmInput(e.target.value)}
                      placeholder="RESTORE_CONFIRM"
                      className="mt-1.5 w-full rounded-lg border border-[#D4B478]/25 bg-[#081726] px-3 py-2 text-xs font-mono text-[#FFF8ED] focus:border-[#D4B478] focus:outline-none"
                    />
                  </div>
                </div>

                {(restoreFile || restoreFilename) && (
                  <p className="text-xs text-[#D4B478]">
                    Nguồn khôi phục đã chọn: {restoreFile ? restoreFile.name : restoreFilename}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={restoring}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-amber-400/50 bg-amber-500/15 px-5 py-2.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-60"
                >
                  <HardDriveUpload className="h-4 w-4" />
                  <span>{restoring ? 'Đang khôi phục...' : 'Tiến hành khôi phục dữ liệu'}</span>
                </button>
              </form>
            </div>
          </motion.section>
        )}
      </main>

      {/* QR Code Preview Modal */}
      <AnimatePresence>
        {qrPreview && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            role="dialog"
            aria-modal="true"
            onClick={() => setQrPreview(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl border border-[#D4B478]/40 bg-[#FFF8ED] p-6 text-center text-[#081726]"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-editorial text-xl font-semibold">Mã QR Thiệp Mời</h3>
                <button type="button" onClick={() => setQrPreview(null)} aria-label="Đóng QR">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <p className="mt-1 text-sm font-semibold text-[#176B3A]">{qrPreview.guest_name}</p>
              <img
                src={qrPreview.qr_data_url}
                alt={`QR Code cho ${qrPreview.guest_name}`}
                className="mx-auto my-4 h-52 w-52 rounded-lg border border-[#081726]/15"
              />
              <a
                href={qrPreview.qr_data_url}
                download={`qr-thiep-moi-${qrPreview.token}.png`}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-md bg-[#081726] px-4 py-2 text-xs font-semibold text-[#FFF8ED]"
              >
                <Download className="h-4 w-4" />
                <span>Tải ảnh QR Code</span>
              </a>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {confirmDelete && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            role="dialog"
            aria-modal="true"
            onClick={() => setConfirmDelete(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-xl border border-rose-400/35 bg-[#122A40] p-6 text-[#FFF8ED]"
            >
              <h3 className="font-editorial text-2xl font-semibold">Xác nhận xóa</h3>
              <p className="mt-2 text-sm text-[#FFF8ED]/80">
                Bạn có chắc chắn muốn xóa vĩnh viễn <strong className="text-[#D4B478]">{confirmDelete.label}</strong>? Thao tác này không thể hoàn tác.
              </p>
              <div className="mt-6 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(null)}
                  className="min-h-[40px] rounded-md border border-[#D4B478]/30 px-4 py-2 text-xs font-medium text-[#FFF8ED]"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={() => void executeConfirmedDelete()}
                  className="min-h-[40px] rounded-md bg-rose-700 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-600"
                >
                  Xóa vĩnh viễn
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
