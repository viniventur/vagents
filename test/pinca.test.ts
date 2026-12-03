import { describe, expect, it } from 'vitest'
import { escalaDaPinca, zoomNoPonto } from '../src/lib/pinca.ts'

/** O deltaY que o Chromium manda para um passo da pinça com essa escala. */
const deltaDaPinca = (escala: number) => -100 * Math.log(escala)

describe('escalaDaPinca', () => {
  it('segue os dedos: um passo da pinça vira a mesma escala', () => {
    expect(escalaDaPinca(deltaDaPinca(1.05))).toBeCloseTo(1.05, 6)
    expect(escalaDaPinca(deltaDaPinca(0.9))).toBeCloseTo(0.9, 6)
  })

  it('somando os passos, abrir os dedos até o dobro dobra o zoom', () => {
    const passos = Array.from({ length: 20 }, () => escalaDaPinca(deltaDaPinca(2 ** (1 / 20))))
    expect(passos.reduce((a, b) => a * b, 1)).toBeCloseTo(2, 6)
  })

  it('um dente do Ctrl + roda dá uns 15%, para os dois lados', () => {
    expect(escalaDaPinca(-100)).toBeCloseTo(1.15, 2)
    expect(escalaDaPinca(100)).toBeCloseTo(1 / 1.15, 2)
  })
})

describe('zoomNoPonto', () => {
  it('deixa o ponto sob o cursor parado na tela', () => {
    const antes = { x: 40, y: -20, zoom: 0.5 }
    const ponto = { x: 300, y: 200 }
    const depois = zoomNoPonto(antes, ponto, 1.5, 0.05, 1.75)
    expect(depois.zoom).toBeCloseTo(0.75)
    // O ponto do mapa sob o cursor, antes e depois.
    const noMapa = (v: typeof antes) => ({ x: (ponto.x - v.x) / v.zoom, y: (ponto.y - v.y) / v.zoom })
    expect(noMapa(depois).x).toBeCloseTo(noMapa(antes).x)
    expect(noMapa(depois).y).toBeCloseTo(noMapa(antes).y)
  })

  it('para nos limites do zoom', () => {
    expect(zoomNoPonto({ x: 0, y: 0, zoom: 1.7 }, { x: 0, y: 0 }, 2, 0.05, 1.75).zoom).toBe(1.75)
    expect(zoomNoPonto({ x: 0, y: 0, zoom: 0.06 }, { x: 0, y: 0 }, 0.5, 0.05, 1.75).zoom).toBe(0.05)
  })
})
