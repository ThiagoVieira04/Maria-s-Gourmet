/**
 * Prepara os vídeos das saladas para a vitrine "Salada grátis" do site.
 *
 * - Remove a faixa de áudio (vídeos mudos) com `-an`;
 * - padroniza em 432x768 (9:16), H.264 + yuv420p + faststart (streaming progressivo);
 * - gera um poster JPG de cada vídeo (capa enquanto carrega e modo "menos movimento").
 *
 * Uso: npm run videos (requer ffmpeg no PATH)
 * Os arquivos finais ficam versionados em public/videos/saladas/.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const assetsDir = path.join(root, "assets");
const outDir = path.join(root, "public", "videos", "saladas");
fs.mkdirSync(outDir, { recursive: true });

const videos = [
  { source: "beterraba-com-cenoura.mp4", output: "beterraba-com-cenoura", posterAt: 1 },
  { source: "cenoura-com-ovo.mp4", output: "cenoura-com-ovo", posterAt: 1 },
  { source: "cenoura-com-vagem-chuchu-e-ovo.mp4", output: "cenoura-com-vagem-chuchu-e-ovo", posterAt: 1 },
  { source: "grão-de-bico.mp4", output: "grao-de-bico", posterAt: 1 },
];

function run(args) {
  const result = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], { stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`ffmpeg terminou com código ${result.status}`);
}

for (const video of videos) {
  const input = path.join(assetsDir, video.source);
  if (!fs.existsSync(input)) throw new Error(`Arquivo não encontrado: ${input}`);
  const mp4 = path.join(outDir, `${video.output}.mp4`);
  const poster = path.join(outDir, `${video.output}.jpg`);

  run([
    "-i",
    input,
    "-an",
    "-vf",
    "scale=-2:768",
    "-c:v",
    "libx264",
    "-preset",
    "slow",
    "-crf",
    "28",
    "-profile:v",
    "main",
    "-level",
    "3.1",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    mp4,
  ]);
  run([
    "-ss",
    String(video.posterAt),
    "-i",
    input,
    "-frames:v",
    "1",
    "-vf",
    "scale=-2:768",
    "-q:v",
    "4",
    poster,
  ]);
  console.log(`vídeo ${video.output}.mp4 + poster ${video.output}.jpg`);
}
