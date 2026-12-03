import { closeDb, initDb } from '../server/db.ts';
import { createConsistentBackup } from '../server/backup.ts';

async function main() {
  const tag = process.argv[2] || 'cli';
  initDb();
  const result = await createConsistentBackup(tag);
  console.log('Đã tạo bản sao lưu thành công:', result);
  closeDb();
}

main().catch((err) => {
  console.error('Sao lưu thất bại:', err);
  closeDb();
  process.exit(1);
});
