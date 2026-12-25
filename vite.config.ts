import adapter from '@sveltejs/adapter-node';
import { withPwa } from '@vite-pwa/sveltekit';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [
		withPwa(
			{
				compilerOptions: {
					// 强制整个项目使用 Svelte 5 runes 模式
					runes: ({ filename }) =>
						filename.split(/[/\\]/).includes('node_modules') ? undefined : true
				},
				adapter: adapter({ out: 'build', precompress: true })
			},
			{
				registerType: 'autoUpdate',
				injectRegister: 'script-defer',
				manifestFilename: 'manifest.webmanifest',
				manifest: {
					name: '花间 · 花园与专注',
					short_name: '花间',
					description: '一个慢慢生长的花园与专注番茄钟：种下种子，专注生活，等花开花。',
					lang: 'zh-CN',
					dir: 'ltr',
					start_url: '/',
					scope: '/',
					display: 'standalone',
					orientation: 'portrait-primary',
					theme_color: '#f5f0e3',
					background_color: '#f5f0e3',
					categories: ['lifestyle', 'health', 'productivity'],
					icons: [
						{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
						{ src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
						{ src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
					]
				},
				includeAssets: [
					'favicon.svg',
					'apple-touch-icon.png',
					'icons/icon-192.png',
					'icons/icon-512.png',
					'icons/icon-maskable-512.png',
					'offline.html'
				],
				swType: 'classic',
				maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
				generateSW: {
					globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2,json,webmanifest}'],
					globStrict: false,
					cleanupOutdatedCaches: true,
					clientsClaim: true,
					skipWaiting: true,
					runtimeCaching: [
						{
							urlPattern: ({ request }: { request: Request }) => request.mode === 'navigate',
							handler: 'NetworkFirst',
							options: {
								cacheName: 'plantapp-pages',
								networkTimeoutSeconds: 4,
								expiration: { maxEntries: 40, maxAgeSeconds: 60 * 60 * 24 * 7 }
							}
						},
						{
							urlPattern: ({ url }: { url: URL }) => url.pathname === '/api/species',
							handler: 'NetworkFirst',
							options: {
								cacheName: 'plantapp-species',
								networkTimeoutSeconds: 3,
								expiration: { maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 * 7 }
							}
						},
						{
							urlPattern: ({ url }: { url: URL }) => url.pathname === '/api/state',
							handler: 'NetworkFirst',
							options: {
								cacheName: 'plantapp-state',
								networkTimeoutSeconds: 2,
								expiration: { maxEntries: 1, maxAgeSeconds: 60 }
							}
						}
					]
				},
				devOptions: { enabled: false }
			}
		),
		tailwindcss()
	]
});
