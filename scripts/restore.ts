import fs from 'node:fs';
import path from 'node:path';
import { closeDb, initDb } from '../server/db.ts';
import { restoreFromBackupBuffer } from '../server/backup.ts';

async function main() {
  const zipArg = process.argv[2];
  const confirmFlag = process.argv[3];

  if (!zipArg || confirmFlag !== '--confirm') {
    console.error('Cách dùng: node scripts/restore.ts <duong-dan-file-backup.zip> --confirm');
    process.exit(1);
  }

  const resolved = path.resolve(zipArg);
  if (!fs.existsSync(resolved)) {
    console.error(`Không tìm thấy file sao lưu: ${resolved}`);
    process.exit(1);
  }

  initDb();
  const buffer = fs.readFileSync(resolved);
  const result = await restoreFromBackupBuffer(buffer);
  console.log('Khôi phục dữ liệu thành công:', result);
  closeDb();
}

main().catch((err) => {
  console.error('Khôi phục thất bại:', err);
  closeDb();
  process.exit(1);
});
