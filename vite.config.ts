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
  workbox:{
    globPatterns:['**/*.{js,css,html,svg,woff2,webp,avif}'],
    navigateFallback:null,
    runtimeCaching:[
      {urlPattern:({url,request,sameOrigin})=>sameOrigin&&request.mode==='navigate'&&['auth','code','token_hash','error','error_code'].some(name=>url.searchParams.has(name)),handler:'NetworkOnly'},
      {urlPattern:({request,sameOrigin})=>sameOrigin&&request.mode==='navigate',handler:'NetworkFirst',options:{
        cacheName:'darbar-pages-v2',networkTimeoutSeconds:4,precacheFallback:{fallbackURL:'/index.html'},expiration:{maxEntries:6,maxAgeSeconds:86400}
      }}
    ]
  }
})]});
