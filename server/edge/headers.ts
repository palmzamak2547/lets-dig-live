import { entryFiles } from '../../src/discovery.ts'

export const fixed = {
  'Content-Security-Policy': [
    "default-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "frame-src https://verify.walletconnect.org", "form-action 'none'", "object-src 'none'",
    "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline'", "font-src 'self' data:",
    "img-src 'self' data: blob:", "media-src 'self' blob: data:", "worker-src 'self' blob:",
    "manifest-src 'self'", "connect-src 'self' blob: data: https://rpc.bitkubchain.io wss://relay.walletconnect.com wss://relay.walletconnect.org"
  ].join('; '),
  'X-Content-Type-Options':'nosniff',
  'X-Frame-Options':'DENY',
  'Permissions-Policy':'camera=(), geolocation=(), microphone=(self), payment=()',
  'Referrer-Policy':'same-origin',
  'Strict-Transport-Security':'max-age=31536000',
  'Cross-Origin-Resource-Policy':'same-origin',
}

export function assetHeaders(paths:string[]){
  const common=Object.entries(fixed).map(([header,value])=>'  '+header+': '+value)
  const directories=['/bank/*','/audio/*','/assets/*','/models/*','/fonts/*']
  const standalone=paths.filter(p=>/^\/[\w.-]+\.[0-9a-f]{16}\.[a-z0-9]+$/.test(p))
  return [
    '/*',...common,
    ...['/','/en',...entryFiles.map(f=>'/'+f)].flatMap(name=>[name,'  Cache-Control: no-store']),
    ...[...directories,...standalone].flatMap(name=>[name,'  Cache-Control: public, max-age=31536000, immutable'])
  ].join('\n')+'\n'
}
