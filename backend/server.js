import express from 'express';
import cors from 'cors';
import multer from 'multer';
import sqlite3 from 'sqlite3';
import { v4 as uuidv4 } from 'uuid';
import sharp from 'sharp';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '50mb' }));

// Збереження файлів у пам'ять для стиснення
const storage = multer.memoryStorage();
const upload = multer({ storage });
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// База даних SQLite
const DB_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
const dbPath = path.join(DB_DIR, 'database.sqlite');
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) console.error('Помилка відкриття бази даних', err);
  else console.log('База SQLite підключена');
});

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS images (
    id TEXT PRIMARY KEY,
    filepath TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    expires_at DATETIME
  )`, (err) => {
    // Якщо колонка expires_at відсутня в старій базі - додаємо її
    db.run(`ALTER TABLE images ADD COLUMN expires_at DATETIME`, () => {});
  });
  
  db.run(`CREATE TABLE IF NOT EXISTS drawings (
    id TEXT PRIMARY KEY,
    image_id TEXT NOT NULL,
    data TEXT,
    parent_id TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(image_id) REFERENCES images(id)
  )`);
});

// Завантаження нового фону зі стисненням
app.post('/api/upload', upload.single('image'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Немає файлу' });
  
  const days = parseInt(req.body.expiresIn) || 30; // За замовчуванням місяць
  const imageId = uuidv4();
  const drawingId = uuidv4();
  
  // Кожне зображення стискається і конвертується в WebP для мікро-ваги
  const filename = uuidv4() + '.webp';
  const filepath = `/uploads/${filename}`;
  const fullPath = path.join(__dirname, 'uploads', filename);

  try {
    const dir = path.join(__dirname, 'uploads');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir);
    
    await sharp(req.file.buffer)
      .resize({ width: 2048, withoutEnlargement: true }) // Розмір не більше 2048px (широкоформат)
      .webp({ quality: 80 }) // Збереже якість на 80%, зменшивши вагу в 10 разів
      .toFile(fullPath);

    const expiresAt = days >= 3650 ? null : `datetime('now', '+${days} days')`;

    const insertQuery = expiresAt 
      ? `INSERT INTO images (id, filepath, expires_at) VALUES (?, ?, ${expiresAt})`
      : `INSERT INTO images (id, filepath, expires_at) VALUES (?, ?, NULL)`;

    db.run(insertQuery, [imageId, filepath], (err) => {
      if (err) return res.status(500).json({ error: 'Помилка БД бази' });
      
      db.run('INSERT INTO drawings (id, image_id, data) VALUES (?, ?, ?)', [drawingId, imageId, '[]'], (err) => {
        if (err) return res.status(500).json({ error: 'Помилка БД малюнка' });
        res.json({ imageId, drawingId, filepath });
      });
    });
  } catch (error) {
    console.error('Sharp error:', error);
    res.status(500).json({ error: 'Помилка оптимізації фото' });
  }
});

// Отримання малюнка по ID
app.get('/api/drawings/:id', (req, res) => {
  const query = `
    SELECT d.id AS drawingId, d.data, d.image_id, i.filepath
    FROM drawings d
    JOIN images i ON d.image_id = i.id
    WHERE d.id = ?
  `;
  db.get(query, [req.params.id], (err, row) => {
    if (err) return res.status(500).json({ error: 'Помилка БД' });
    if (!row) return res.status(404).json({ error: 'Не знайдено' });
    res.json(row);
  });
});

// Оновлення векторів малюнка (Збереження)
app.put('/api/drawings/:id', (req, res) => {
  const { data } = req.body;
  if (!data) return res.status(400).json({ error: 'Немає даних' });
  
  db.run('UPDATE drawings SET data = ? WHERE id = ?', [data, req.params.id], function(err) {
    if (err) return res.status(500).json({ error: 'Помилка БД' });
    if (this.changes === 0) return res.status(404).json({ error: 'Малюнок не знайдено' });
    res.json({ success: true });
  });
});

// Відгалуження (Fork) - створення копії "Share to copy"
app.post('/api/drawings/fork/:id', (req, res) => {
  const parentId = req.params.id;
  
  db.get('SELECT image_id, data FROM drawings WHERE id = ?', [parentId], (err, row) => {
    if (err) return res.status(500).json({ error: 'Помилка БД' });
    if (!row) return res.status(404).json({ error: 'Оригінал не знайдено' });
    
    const newDrawingId = uuidv4();
    db.run('INSERT INTO drawings (id, image_id, data, parent_id) VALUES (?, ?, ?, ?)', 
      [newDrawingId, row.image_id, row.data, parentId], (err) => {
      if (err) return res.status(500).json({ error: 'Помилка при копіюванні' });
      res.json({ newDrawingId });
    });
  });
});

// Serve frontend static files
app.use(express.static(path.join(__dirname, '../frontend/dist')));

// Fallback to index.html for SPA routing
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/dist', 'index.html'));
});

// Автоматичне очищення серверу (щоб не засмічувався диск)
function cleanupOldData() {
  console.log(`[Cleanup] Запуск очищення файлів, чий термін життя сплинув...`);
  
  // Якщо expiresIn минув (і не NULL) - видаляємо зображення
  db.all(`SELECT id, filepath FROM images WHERE expires_at IS NOT NULL AND expires_at < datetime('now')`, [], (err, rows) => {
    if (err || !rows) return;
    
    let deletedCount = 0;
    rows.forEach(row => {
      const filename = row.filepath.split('/').pop();
      const fullPath = path.join(__dirname, 'uploads', filename);
      if (fs.existsSync(fullPath)) {
        try { 
          fs.unlinkSync(fullPath); 
          deletedCount++;
        } catch (e) { console.error('Помилка видалення файлу:', e); }
      }
      db.run('DELETE FROM images WHERE id = ?', [row.id]);
    });
    if (deletedCount > 0) console.log(`[Cleanup] Авто-видалено фотографій: ${deletedCount}`);
  });
  
  // Також підчищаємо всі малюнки які не мають фону
  db.run(`DELETE FROM drawings WHERE image_id NOT IN (SELECT id FROM images)`, function(err) {
    if (this.changes > 0) console.log(`[Cleanup] Видалено порожніх або старих векторів: ${this.changes}`);
  });
}

// Запускаємо раз на добу
setInterval(cleanupOldData, 24 * 60 * 60 * 1000);
// Також перевіряємо через хвилину після запуску сервера
setTimeout(cleanupOldData, 60000);

app.listen(PORT, () => {
  console.log(`Backend is running on http://localhost:${PORT}`);
});
