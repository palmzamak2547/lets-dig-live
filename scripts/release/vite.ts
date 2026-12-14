import type { Plugin } from 'vite'

export const releaseInput = 'release-input.json'

/** Public builds copy only explicitly used files during packaging. Resolve
 * fonts through Vite, including declarations nested under CSS @imports, so
 * a changed font also invalidates the referencing CSS and JS chunk hashes. */
export function publicAssets(): Plugin {
  return {
    name: 'lets-dig-public-assets',
    enforce: 'pre',
    apply: (_config, env) => env.command === 'build' && env.mode === 'public',
    config() {
      return {
        build: { copyPublicDir: false, manifest: releaseInput, sourcemap: false, reportCompressedSize: false },
        css: { postcss: { plugins: [{
          postcssPlugin: 'lets-dig-fonts',
          Declaration(css: { prop: string; value: string }) {
            if (css.prop === 'src') css.value = css.value.replace(/url\((['"]?)\/fonts\//g, 'url($1/public/fonts/')
          },
        }] } },
      }
    },
  }
}
