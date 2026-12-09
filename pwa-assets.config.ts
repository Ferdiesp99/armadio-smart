import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

const background = '#1e3a5f';

// PNG icons (64/192/512, maskable 512, apple-touch 180, favicon) generated from public/icon.svg.
export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, resizeOptions: { background } },
    apple: { ...minimal2023Preset.apple, resizeOptions: { background } },
  },
  images: ['public/icon.svg'],
});
