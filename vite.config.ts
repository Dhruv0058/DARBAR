import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {VitePWA} from 'vite-plugin-pwa';
export default defineConfig({build:{rollupOptions:{output:{manualChunks(id){
  if(id.includes('/node_modules/@supabase/')) return 'supabase';
}}}},plugins:[react(),VitePWA({
  registerType:'autoUpdate',
  includeAssets:['darbar.svg'],
  manifest:{name:'DARBAR',short_name:'DARBAR',start_url:'/',display:'standalone',
    theme_color:'#222D52',background_color:'#EEE5D9',
    icons:[{src:'/darbar.svg',sizes:'any',type:'image/svg+xml',purpose:'any'}]},
  workbox:{globPatterns:['**/*.{js,css,html,svg,woff2,webp,avif}'],navigateFallback:'/index.html'}
})]});
