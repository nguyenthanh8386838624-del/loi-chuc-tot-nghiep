import bcrypt from 'bcryptjs';
import { closeDb, initDb } from '../server/db.ts';

const [, , usernameArg, passwordArg] = process.argv;

if (!usernameArg || !passwordArg) {
  console.error('Cách dùng: node scripts/create-admin.ts <username> <password>');
  process.exit(1);
}

const username = usernameArg.trim();
if (!/^[A-Za-z0-9_.-]{3,50}$/.test(username)) {
  console.error('Tên đăng nhập phải dài 3–50 ký tự (chữ cái, số, ., _, -).');
  process.exit(1);
}
if (passwordArg.length < 8) {
  console.error('Mật khẩu phải có ít nhất 8 ký tự.');
  process.exit(1);
}

const db = initDb();
const hash = bcrypt.hashSync(passwordArg, 12);

const existing = db.prepare('SELECT id FROM admins WHERE username = ?').get(username) as
  | { id: number }
  | undefined;

if (existing) {
  db.prepare('UPDATE admins SET password_hash = ? WHERE id = ?').run(hash, existing.id);
  console.log(`Đã cập nhật mật khẩu cho tài khoản quản trị "${username}".`);
} else {
  db.prepare('INSERT INTO admins (username, password_hash) VALUES (?, ?)').run(username, hash);
  console.log(`Đã tạo tài khoản quản trị "${username}".`);
}

closeDb();
