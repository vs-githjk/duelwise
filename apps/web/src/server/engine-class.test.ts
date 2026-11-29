import { describe, expect, test } from 'bun:test'
import { engineClass } from './engine-class'

const UA = {
  chromeMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  chromeAndroid: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36',
  edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0',
  safariMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  safariIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  chromeIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0.0.0 Mobile/15E148 Safari/604.1',
  firefoxIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/131.0 Mobile/15E148 Safari/605.1.15',
  firefoxMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:131.0) Gecko/20100101 Firefox/131.0',
  firefoxAndroid: 'Mozilla/5.0 (Android 14; Mobile; rv:131.0) Gecko/131.0 Firefox/131.0',
}

describe('engineClass: the rendering engine of a browser string, nothing else', () => {
  test('Chrome, Edge and Android Chrome are blink', () => {
    expect(engineClass(UA.chromeMac)).toBe('blink')
    expect(engineClass(UA.chromeAndroid)).toBe('blink')
    expect(engineClass(UA.edge)).toBe('blink')
  })
  test('Safari and every iPhone browser are webkit (iOS makes them all use WebKit)', () => {
    expect(engineClass(UA.safariMac)).toBe('webkit')
    expect(engineClass(UA.safariIphone)).toBe('webkit')
    expect(engineClass(UA.chromeIphone)).toBe('webkit')
    expect(engineClass(UA.firefoxIphone)).toBe('webkit')
  })
  test('desktop and Android Firefox are gecko', () => {
    expect(engineClass(UA.firefoxMac)).toBe('gecko')
    expect(engineClass(UA.firefoxAndroid)).toBe('gecko')
  })
  test('missing or unknown strings are unknown', () => {
    expect(engineClass(null)).toBe('unknown')
    expect(engineClass(undefined)).toBe('unknown')
    expect(engineClass('')).toBe('unknown')
    expect(engineClass('curl/8.4.0')).toBe('unknown')
  })
})
