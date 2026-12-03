// A pinça do touchpad chega à página como um "wheel" com o Ctrl apertado. O Chromium (e o WebView2) põe
// nele deltaY = -100 × ln(escala), então Math.exp(-deltaY / 100) é a própria escala dos dedos. O React
// Flow só acelera a pinça no Mac: no Windows, abrir os dedos até o dobro dava uns 10% de zoom. Aqui o
// mapa segue os dedos, com o ponto sob o cursor parado no lugar.

export type Vista = { x: number; y: number; zoom: number }

/** O Ctrl + roda do mouse vem de 100 em 100 por dente: limitado assim, cada dente dá os mesmos 15% da
 * roda sozinha no React Flow. Um passo da pinça, mesmo rápida, fica bem abaixo disso. */
const MAIOR_PASSO = 14

/** Quanto o zoom muda num "wheel" com Ctrl (maior que 1 aproxima). */
export function escalaDaPinca(deltaY: number): number {
  return Math.exp(-Math.max(-MAIOR_PASSO, Math.min(MAIOR_PASSO, deltaY)) / 100)
}

/** O zoom vezes `escala`, dentro dos limites, com `ponto` (em pixels do canvas) parado na tela. */
export function zoomNoPonto(vista: Vista, ponto: { x: number; y: number }, escala: number, min: number, max: number): Vista {
  const zoom = Math.min(max, Math.max(min, vista.zoom * escala))
  const k = zoom / vista.zoom
  return { x: ponto.x - (ponto.x - vista.x) * k, y: ponto.y - (ponto.y - vista.y) * k, zoom }
}
