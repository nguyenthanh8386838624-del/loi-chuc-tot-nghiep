# Sổ Lưu Niệm & Thiệp Mời Tốt Nghiệp 2026 — Nguyễn Văn Thạnh

Website thiệp mời tốt nghiệp kết hợp sổ lưu niệm điện tử cá nhân dành cho **Nguyễn Văn Thạnh** — Trường Đại học Nông Lâm TP.HCM (04/12/2026, 11h30 – 13h00).

## Kiến trúc & Lưu trữ lâu dài

- **Frontend**: React 19, TypeScript, Tailwind CSS, Motion for React, Lucide Icons.
- **Backend**: Node.js + Express (`server.ts`).
- **Database**: SQLite (`better-sqlite3`, chế độ WAL, Foreign Keys, versioned migrations) lưu mặc định tại `data/graduation.sqlite`.
- **Ảnh kỷ niệm**: Xử lý qua Multer + Sharp (kiểm tra định dạng thật JPEG/PNG/WebP, xóa toàn bộ metadata EXIF, tạo ảnh gốc đã làm sạch & thumbnail WebP) lưu tại `data/uploads/`. Không lưu Base64 trong SQLite và không phục vụ trực tiếp thư mục `/data`.
- **Sao lưu & Khôi phục**:
  - Sử dụng **SQLite Online Backup API** (`db.backup`) để tạo bản snapshot nhất quán ngay cả khi có kết nối đang ghi.
  - Đóng gói kèm toàn bộ `uploads/` và `manifest.json` (có mã SHA-256) thành file `.zip` tại `BACKUP_DIR` (có thể cấu hình ra ổ đĩa/NAS khác với `DATA_DIR`).
  - Tự động sao lưu hằng ngày và giữ tối thiểu **30 bản sao lưu hằng ngày**.

## Chạy phát triển (Development)

```bash
cp .env.example .env
npm install
npm run dev
```

Mở trình duyệt tại `http://localhost:3000`.

## Khởi tạo tài khoản quản trị

1. Truy cập `/admin` lần đầu tiên và điền biểu mẫu **Thiết lập quản trị lần đầu** để tạo tài khoản chủ website (mật khẩu được hash bằng `bcryptjs`).
2. Hoặc chạy lệnh CLI trên máy chủ:
   ```bash
   node scripts/create-admin.ts nguyenvanthanh "MatKhauManhCuaBan"
   ```
3. Hoặc cấu hình `ADMIN_USERNAME` và `ADMIN_PASSWORD` trong file `.env` / Docker environment.

## Triển khai Docker (Khuyên dùng cho VPS lâu dài)

> **Lưu ý quan trọng**: Luôn chỉ chạy **1 instance** duy nhất ghi vào SQLite và mount volume persistent vào `/app/data` (cũng như mount riêng `/app/backups` sang ổ đĩa dự phòng nếu có). Không triển khai SQLite trên filesystem tạm thời của Cloud Run nếu muốn lưu kỷ niệm vĩnh viễn.

```bash
cp .env.example .env
docker compose up -d --build
```

## Sao lưu & Khôi phục qua dòng lệnh (CLI)

- **Tạo bản sao lưu ngay**:
  ```bash
  node scripts/backup.ts manual
  ```
- **Khôi phục từ file ZIP** (luôn tự động kiểm tra `PRAGMA integrity_check` và tạo bản sao lưu `pre-restore` trước khi ghi đè):
  ```bash
  node scripts/restore.ts ./backups/grad-backup-2026-12-04_12-00-00-manual.zip --confirm
  ```
- Bạn cũng có thể thực hiện toàn bộ thao tác tạo bản sao lưu, tải ZIP toàn bộ kỷ niệm, xuất CSV/JSON và khôi phục ngay trong trang `/admin` (tab **Xuất & Sao lưu**).
