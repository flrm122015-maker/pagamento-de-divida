import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: '/pagamento-de-divida/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Meu Controle - Pagamento de Dívidas',
        short_name: 'Meu Controle',
        description: 'Controle de clientes, dívidas e recebimentos.',
        theme_color: '#172b4d',
        background_color: '#ffffff',
        display: 'standalone',
        scope: '/pagamento-de-divida/',
        start_url: '/pagamento-de-divida/',
        icons: [
          {
            src: '/pagamento-de-divida/icons/icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any'
          },
          {
            src: '/pagamento-de-divida/icons/icon-maskable.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'maskable'
          }
        ]
      }
    })
  ]
})
