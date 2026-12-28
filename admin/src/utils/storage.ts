const THEME_KEY = 'soull_admin_theme_v2';

export function purgeLegacyDemoStorage(): void {
  try {
    localStorage.removeItem('soull_team_admin_store_v1');
    localStorage.removeItem('soull_team_admin_auth_v1');
    localStorage.removeItem('soull_team_admin_theme_v1');
    localStorage.removeItem('soull_admin_empty_store_v2');
    sessionStorage.removeItem('soull_team_admin_auth_v1');
    sessionStorage.removeItem('soull_admin_empty_auth_v2');
  } catch {
    // ignore storage errors
  }
}

export function loadTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore storage errors
  }
  return 'light';
}

export function saveTheme(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // ignore storage errors
  }
}

export function compressImageFile(
  file: File,
  maxWidth = 960,
  quality = 0.82,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const result = String(reader.result);
      const img = new Image();
      img.onerror = () => resolve(result);
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(result);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const mime = file.type === 'image/png' && maxWidth <= 256 ? 'image/png' : 'image/jpeg';
        resolve(canvas.toDataURL(mime, quality));
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}
