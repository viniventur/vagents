// O icon.ico do Windows, com um desenho para cada tamanho que o Windows pede.
//
// O `pnpm tauri icon` põe no icon.ico só 16, 24, 32, 48, 64 e 256 px. Quando falta o tamanho exato, o
// Windows pega o mais próximo e o estica: os ícones grandes da área de trabalho (96 px) saíam do de
// 64 px ampliado, borrados. Aqui cada tamanho das escalas de tela de 100%, 125%, 150% e 200% sai
// desenhado direto do fonte.svg, pelo mesmo `tauri icon`, e o resto continua com o `pnpm tauri icon`.
//
// Uso: pnpm icone (depois do `pnpm tauri icon src-tauri/icons/fonte.svg`, que reescreve o icon.ico).

import { run } from "@tauri-apps/cli";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ICONES = join(import.meta.dirname, "..", "src-tauri", "icons");

// Os tamanhos de base do Windows (16 e 24 nos menus, na barra de título e na de tarefas; 32 e 48 nas
// listas e na área de trabalho média; 96 na área de trabalho grande) em cada escala, e o de 256 px,
// que o Windows reduz para o resto.
const BASES = [16, 24, 32, 48, 96];
const ESCALAS = [1, 1.25, 1.5, 2];
const TAMANHOS = [...new Set([...BASES.flatMap((base) => ESCALAS.map((escala) => base * escala)), 256])].sort((a, b) => a - b);

const pasta = mkdtempSync(join(tmpdir(), "vagents-icone-"));
try {
  await run(["icon", join(ICONES, "fonte.svg"), "--output", pasta, "--png", TAMANHOS.join(",")], "tauri");
  const imagens = TAMANHOS.map((tamanho) => ({ tamanho, png: readFileSync(join(pasta, `${tamanho}x${tamanho}.png`)) }));
  writeFileSync(join(ICONES, "icon.ico"), ico(imagens));
  console.log(`icon.ico: ${TAMANHOS.join(", ")} px`);
} finally {
  rmSync(pasta, { recursive: true, force: true });
}

/** Um .ico com uma imagem PNG (RGBA, 32 bits) por tamanho, do menor ao maior. */
function ico(imagens) {
  const cabecalho = Buffer.alloc(6);
  cabecalho.writeUInt16LE(1, 2); // ícone, não cursor
  cabecalho.writeUInt16LE(imagens.length, 4);
  let posicao = cabecalho.length + 16 * imagens.length;
  const entradas = imagens.map(({ tamanho, png }) => {
    const entrada = Buffer.alloc(16);
    entrada.writeUInt8(tamanho % 256, 0); // largura e altura: 0 quer dizer 256
    entrada.writeUInt8(tamanho % 256, 1);
    entrada.writeUInt16LE(1, 4); // planos
    entrada.writeUInt16LE(32, 6); // bits por pixel
    entrada.writeUInt32LE(png.length, 8);
    entrada.writeUInt32LE(posicao, 12);
    posicao += png.length;
    return entrada;
  });
  return Buffer.concat([cabecalho, ...entradas, ...imagens.map(({ png }) => png)]);
}
