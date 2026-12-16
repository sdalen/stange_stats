import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// API-et bak live.hockey.no sender ingen CORS-headere, så vi proxyer via Vite (dev + preview).
const proxy = {
  '/api': {
    target: 'https://sf34-terminlister-prod-app.azurewebsites.net',
    changeOrigin: true,
    rewrite: (path: string) => path.replace(/^\/api/, ''),
  },
}

export default defineConfig({
  // Relative stier, så bygget virker under https://<bruker>.github.io/stange_stats/
  base: './',
  plugins: [react(), tailwindcss()],
  // Polling: filendringer ble ikke fanget opp av den vanlige filovervåkingen på denne maskinen.
  server: { proxy, watch: { usePolling: true, interval: 300 } },
  preview: { proxy },
})
