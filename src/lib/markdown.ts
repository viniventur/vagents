// Um markdown pequeno, para o plano do Claude no popup da pergunta: títulos, listas, blocos de código,
// citações e parágrafos; no texto, `código`, **negrito** e *itálico*. Vira dados (a tela monta os elementos):
// nada de HTML cru.

export type Trecho = { tipo: 'texto' | 'codigo' | 'negrito' | 'italico'; texto: string }

export type Bloco =
  | { tipo: 'titulo'; nivel: 1 | 2 | 3; trechos: Trecho[] }
  | { tipo: 'paragrafo'; trechos: Trecho[] }
  | { tipo: 'lista'; ordenada: boolean; itens: Trecho[][] }
  | { tipo: 'codigo'; texto: string }
  | { tipo: 'citacao'; trechos: Trecho[] }
  | { tipo: 'linha' }

/** O texto de uma linha em trechos: `código` primeiro (nada dentro dele é formatação), depois **negrito** e
 *  *itálico*. */
export function trechos(linha: string): Trecho[] {
  const saida: Trecho[] = []
  const padrao = /`([^`]+)`|\*\*([^*]+)\*\*|__([^_]+)__|\*([^*\s][^*]*)\*/g
  let ultimo = 0
  for (const m of linha.matchAll(padrao)) {
    if (m.index > ultimo) saida.push({ tipo: 'texto', texto: linha.slice(ultimo, m.index) })
    if (m[1] !== undefined) saida.push({ tipo: 'codigo', texto: m[1] })
    else if (m[2] !== undefined || m[3] !== undefined) saida.push({ tipo: 'negrito', texto: m[2] ?? m[3] ?? '' })
    else saida.push({ tipo: 'italico', texto: m[4] ?? '' })
    ultimo = m.index + m[0].length
  }
  if (ultimo < linha.length) saida.push({ tipo: 'texto', texto: linha.slice(ultimo) })
  return saida
}

const ITEM = /^\s*(?:[-*+]|(\d+)[.)])\s+(.*)$/

export function blocos(markdown: string): Bloco[] {
  const linhas = markdown.replace(/\r\n?/g, '\n').split('\n')
  const saida: Bloco[] = []
  let paragrafo: string[] = []
  const fecharParagrafo = () => {
    if (paragrafo.length) saida.push({ tipo: 'paragrafo', trechos: trechos(paragrafo.join(' ')) })
    paragrafo = []
  }
  const em = (i: number) => linhas[i] ?? ''
  for (let i = 0; i < linhas.length; i++) {
    const linha = em(i)
    if (/^\s*```/.test(linha)) {
      fecharParagrafo()
      const codigo: string[] = []
      while (++i < linhas.length && !/^\s*```/.test(em(i))) codigo.push(em(i))
      saida.push({ tipo: 'codigo', texto: codigo.join('\n') })
      continue
    }
    const titulo = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(linha)
    if (titulo) {
      fecharParagrafo()
      const nivel = Math.min(3, (titulo[1] ?? '#').length) as 1 | 2 | 3
      saida.push({ tipo: 'titulo', nivel, trechos: trechos(titulo[2] ?? '') })
      continue
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(linha)) {
      fecharParagrafo()
      saida.push({ tipo: 'linha' })
      continue
    }
    const item = ITEM.exec(linha)
    if (item) {
      fecharParagrafo()
      const ordenada = item[1] !== undefined
      const itens: Trecho[][] = [trechos(item[2] ?? '')]
      while (i + 1 < linhas.length) {
        const proximo = ITEM.exec(em(i + 1))
        if (proximo && (proximo[1] !== undefined) === ordenada) {
          itens.push(trechos(proximo[2] ?? ''))
          i++
        } else if (/^\s{2,}\S/.test(em(i + 1)) && !proximo) {
          // A continuação do item, recuada.
          itens[itens.length - 1]?.push({ tipo: 'texto', texto: ' ' }, ...trechos(em(i + 1).trim()))
          i++
        } else break
      }
      saida.push({ tipo: 'lista', ordenada, itens })
      continue
    }
    const citacao = /^\s*>\s?(.*)$/.exec(linha)
    if (citacao) {
      fecharParagrafo()
      saida.push({ tipo: 'citacao', trechos: trechos(citacao[1] ?? '') })
      continue
    }
    if (!linha.trim()) {
      fecharParagrafo()
      continue
    }
    paragrafo.push(linha.trim())
  }
  fecharParagrafo()
  return saida
}

/** Uma linha do desenho de uma opção: como veio, com o recuo; o título (# ...) sem os #. */
export type LinhaDoDesenho = { titulo: boolean; trechos: Trecho[] }

/**
 * O desenho de uma opção do AskUserQuestion (o preview): markdown numa caixa de fonte fixa, como o terminal
 * mostra. É um esboço de tela, um diagrama ou um trecho de código: cada linha fica como veio, com os espaços
 * (o desenho depende deles). Dentro de ``` tudo é literal e as cercas somem; fora, só # (título), **negrito**
 * e `código` viram formatação. O *itálico* não: num desenho, o * é traço.
 */
export function linhasDoDesenho(desenho: string): LinhaDoDesenho[] {
  const saida: LinhaDoDesenho[] = []
  let noCodigo = false
  for (const linha of desenho.replace(/\r\n?/g, '\n').split('\n')) {
    if (/^\s*```/.test(linha)) {
      noCodigo = !noCodigo
      continue
    }
    if (noCodigo) {
      saida.push({ titulo: false, trechos: linha ? [{ tipo: 'texto', texto: linha }] : [] })
      continue
    }
    const titulo = /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(linha)
    saida.push(titulo ? { titulo: true, trechos: trechosDoDesenho(titulo[1] ?? '') } : { titulo: false, trechos: trechosDoDesenho(linha) })
  }
  // A cerca que fecha no fim deixa uma linha vazia sobrando.
  while (saida.length && saida[saida.length - 1]?.trechos.length === 0) saida.pop()
  return saida
}

function trechosDoDesenho(linha: string): Trecho[] {
  const saida: Trecho[] = []
  let ultimo = 0
  for (const m of linha.matchAll(/`([^`]+)`|\*\*([^*\s](?:[^*]*[^*\s])?)\*\*/g)) {
    if (m.index > ultimo) saida.push({ tipo: 'texto', texto: linha.slice(ultimo, m.index) })
    saida.push(m[1] !== undefined ? { tipo: 'codigo', texto: m[1] } : { tipo: 'negrito', texto: m[2] ?? '' })
    ultimo = m.index + m[0].length
  }
  if (ultimo < linha.length) saida.push({ tipo: 'texto', texto: linha.slice(ultimo) })
  return saida
}
