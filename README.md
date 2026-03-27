# DrawShare 🎨

DrawShare is a highly optimized, lightweight, and modern collaborative drawing web application. It allows users to upload a background image, draw on top of it using vector tools, and share a unique link with others (either for collaborative cloning or read-only preview).

## ✨ Features
- **Vector Drawing**: Powered by Fabric.js, providing sharp vector tools (pan, zoom, brush, eraser).
- **Glassmorphism UI**: Beautiful, modern aesthetic with a dark mode base and responsive design.
- **Image Compression**: Uploaded images are highly compressed into `.webp` server-side via Sharp.
- **Smart Data Retention**: Select life spans for your drawings (from 1 week to 1 year). An automated cleanup system purges expired data.
- **Share Links**: Secure UUID-based sharing links.
- **Localization**: Supports English and Ukrainian out of the box.

## 🚀 Tech Stack
- Frontend: Vanilla JS, Canvas API, Fabric.js, i18next
- Backend: Node.js, Express, Multer, Sharp (Image compression), SQLite
- Infrastructure: Docker & Docker Compose

## 🛠 Running the Project

### With Docker (Recommended)
This is the easiest way to deploy and run the app. It uses **Named Volumes** to securely persist your database and drawings.

```bash
docker compose up -d --build
```
The app will be accessible at: `http://localhost:3000`

### Local Development
To run without Docker, ensure you have Node.js installed.

1. **Install Dependencies**
   ```bash
   cd frontend
   npm install
   
   cd ../backend
   npm install
   ```

2. **Build Frontend**
   ```bash
   cd frontend
   npm run build
   ```

3. **Start Backend**
   ```bash
   cd backend
   node server.js
   ```

## 📂 File Persistence
- **Docker**: The database and compiled image files are securely stored inside Docker volumes (`drawshare_data` and `drawshare_uploads`).
- **Local**: `backend/data/database.sqlite` and `backend/data/uploads/` will be generated.

## 🌐 Localization
To update translations, edit the `frontend/public/locales/` directory. Keys are grouped by sections (e.g., zoom, draw tools, share panel).
