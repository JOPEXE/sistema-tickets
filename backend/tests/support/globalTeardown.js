import fs from 'node:fs';

export default async function globalTeardown() {
  const dir = process.env.UPLOAD_DIR;
  if (process.env.TEST_DATABASE_URL && dir && dir.includes('soporte-uploads-')) fs.rmSync(dir, { recursive: true, force: true });
}
