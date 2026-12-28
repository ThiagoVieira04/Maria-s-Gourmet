/**
 * Trata as fotos reais da loja (pasta assets/photos) e gera as imagens finais
 * usadas no site, além do cartão de compartilhamento (og-image.jpg).
 *
 * Tratamento aplicado em cada foto:
 *  - recorte 4:3 fechado no prato/salada (remove fundo e objetos sobrando);
 *  - correção de cor: tom levemente mais quente, mais contraste e saturação
 *    para valorizar o arroz, o feijão, a carne e os legumes;
 *  - nitidez moderada no centro e desfoque suave nas bordas (profundidade de campo);
 *  - vinheta escura nas bordas para direcionar o olhar ao prato.
 *
 * Saídas em public/images: JPG (fallback) + WebP (usado via <picture>).
 * Uso: npm run assets:real
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const root = process.cwd();
const photosDir = path.join(root, "assets", "photos");
const imagesDir = path.join(root, "public", "images");
const brandDir = path.join(root, "public", "brand");

const SOURCES = {
  frango: path.join(photosDir, "quentinha-frango.jpeg"),
  costela: path.join(photosDir, "quentinha-costela.jpeg"),
  salada: path.join(photosDir, "salada.jpeg"),
};

const GOLD = "#e2ad4f";
const CREAM = "#fff6e8";

/** Matriz de cor: aquece levemente (mais vermelho, menos azul) sem estourar os brancos. */
const WARM = [
  [1.045, 0.004, 0.0],
  [0.008, 1.008, 0.0],
  [0.0, 0.004, 0.935],
];
const WARM_BEEF = [
  [1.055, 0.005, 0.0],
  [0.01, 1.012, 0.0],
  [0.0, 0.004, 0.925],
];

function vignetteSvg(width, height, strength) {
  return Buffer.from(`
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="v" cx="50%" cy="49%" r="72%">
          <stop offset="52%" stop-color="#160604" stop-opacity="0"/>
          <stop offset="82%" stop-color="#160604" stop-opacity="${(strength * 0.45).toFixed(2)}"/>
          <stop offset="100%" stop-color="#160604" stop-opacity="${strength}"/>
        </radialGradient>
      </defs>
      <rect width="100%" height="100%" fill="url(#v)"/>
    </svg>
  `);
}

/** Máscara radial: transparente no centro (mantém nítido) e opaca nas bordas (aplica o desfoque). */
function edgeBlurMaskSvg(width, height) {
  return Buffer.from(`
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="m" cx="50%" cy="50%" r="72%">
          <stop offset="55%" stop-color="#fff" stop-opacity="0"/>
          <stop offset="86%" stop-color="#fff" stop-opacity="0.85"/>
          <stop offset="100%" stop-color="#fff" stop-opacity="1"/>
        </radialGradient>
      </defs>
      <rect width="100%" height="100%" fill="url(#m)"/>
    </svg>
  `);
}

async function processPhoto({ source, output, crop, width, height, grade, vignette, edgeBlur }) {
  if (!fs.existsSync(source)) {
    throw new Error(`Foto original não encontrada: ${path.relative(root, source)}`);
  }

  const { left, top, cropWidth, cropHeight } = crop;
  let base = sharp(source)
    .rotate()
    .extract({ left, top, width: cropWidth, height: cropHeight })
    .resize(width, height, { fit: "cover", kernel: "lanczos3" })
    .recomb(grade.recomb)
    .linear(grade.contrast, grade.offset)
    .modulate({ brightness: grade.brightness, saturation: grade.saturation })
    .sharpen({ sigma: grade.sharpen, m1: 0.5, m2: 1.8 });

  let image = await base.png().toBuffer();

  if (edgeBlur > 0) {
    const blurred = await sharp(image).blur(edgeBlur).png().toBuffer();
    const masked = await sharp(blurred)
      .composite([{ input: edgeBlurMaskSvg(width, height), blend: "dest-in" }])
      .png()
      .toBuffer();
    image = await sharp(image).composite([{ input: masked, blend: "over" }]).png().toBuffer();
  }

  if (vignette > 0) {
    image = await sharp(image).composite([{ input: vignetteSvg(width, height, vignette), blend: "over" }]).png().toBuffer();
  }

  const jpgPath = path.join(imagesDir, `${output}.jpg`);
  const webpPath = path.join(imagesDir, `${output}.webp`);
  await sharp(image).jpeg({ quality: 84, mozjpeg: true }).toFile(jpgPath);
  await sharp(image).webp({ quality: 82 }).toFile(webpPath);
  console.log(
    `foto  ${output}.jpg + .webp  (${width}x${height}, ${Math.round(fs.statSync(jpgPath).size / 1024)} KB / ${Math.round(fs.statSync(webpPath).size / 1024)} KB)`,
  );
  return image;
}

/** Gera o cartão Open Graph 1200x630 com a foto real da quentinha e a marca. */
async function buildOgImage(photoBuffer) {
  const width = 1200;
  const height = 630;
  const photoW = 420;
  const photoH = 440;
  const photoX = 710;
  const photoY = 90;

  const background = Buffer.from(`
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="g" cx="82%" cy="16%" r="95%">
          <stop offset="0%" stop-color="#7c1a25"/>
          <stop offset="60%" stop-color="#4a0c13"/>
          <stop offset="100%" stop-color="#26060a"/>
        </radialGradient>
        <pattern id="dots" width="26" height="26" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1.5" fill="${GOLD}" fill-opacity="0.10"/>
        </pattern>
      </defs>
      <rect width="${width}" height="${height}" fill="url(#g)"/>
      <rect width="${width}" height="${height}" fill="url(#dots)"/>
      <circle cx="${photoX + photoW / 2}" cy="${photoY + photoH / 2}" r="292" fill="none" stroke="${GOLD}" stroke-opacity="0.24" stroke-width="2"/>
      <circle cx="${photoX + photoW / 2}" cy="${photoY + photoH / 2}" r="326" fill="none" stroke="${GOLD}" stroke-opacity="0.10" stroke-width="1.5"/>
      <rect x="${photoX + 8}" y="${photoY + 10}" width="${photoW}" height="${photoH}" rx="42" fill="#12030a" opacity="0.45"/>

      <rect x="72" y="58" width="86" height="86" rx="24" fill="none" stroke="${GOLD}" stroke-opacity="0.75" stroke-width="3"/>
      <text x="182" y="112" font-family="Arial, sans-serif" font-size="23" font-weight="700" letter-spacing="2.6" fill="${GOLD}">PIABETÁ • MAGÉ/RJ</text>

      <text x="70" y="272" font-family="Georgia, 'Times New Roman', serif" font-size="66" font-weight="700" fill="${CREAM}">Maria's Gourmet</text>
      <text x="74" y="326" font-family="Arial, sans-serif" font-size="25" font-weight="700" letter-spacing="3" fill="${GOLD}">QUENTINHAS CASEIRAS • R$ 12</text>

      <text x="74" y="394" font-family="Arial, sans-serif" font-size="26" fill="${CREAM}" fill-opacity="0.88">Faça seu pedido pelo nosso link e receba</text>
      <text x="74" y="432" font-family="Arial, sans-serif" font-size="26" fill="${CREAM}" fill-opacity="0.88">no conforto do seu lar.</text>

      <text x="74" y="560" font-family="Arial, sans-serif" font-size="22" font-weight="700" fill="${GOLD}">Salada à parte grátis • Entrega em Piabetá e região</text>
    </svg>
  `);

  const roundedMask = Buffer.from(
    `<svg width="${photoW}" height="${photoH}" xmlns="http://www.w3.org/2000/svg"><rect width="${photoW}" height="${photoH}" rx="42" ry="42" fill="#fff"/></svg>`,
  );
  const photo = await sharp(photoBuffer)
    .resize(photoW, photoH, { fit: "cover", position: "centre" })
    .composite([{ input: roundedMask, blend: "dest-in" }])
    .png()
    .toBuffer();

  const frame = Buffer.from(`
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <rect x="${photoX}" y="${photoY}" width="${photoW}" height="${photoH}" rx="42" fill="none" stroke="${GOLD}" stroke-opacity="0.8" stroke-width="4"/>
    </svg>
  `);

  const logo = await sharp(path.join(brandDir, "logo-original.jpeg"))
    .resize(74, 74, { fit: "cover" })
    .composite([{ input: Buffer.from(`<svg width="74" height="74" xmlns="http://www.w3.org/2000/svg"><rect width="74" height="74" rx="19" fill="#fff"/></svg>`), blend: "dest-in" }])
    .png()
    .toBuffer();

  await sharp(background)
    .composite([
      { input: logo, left: 78, top: 64 },
      { input: photo, left: photoX, top: photoY },
      { input: frame, left: 0, top: 0 },
    ])
    .jpeg({ quality: 86, mozjpeg: true })
    .toFile(path.join(root, "public", "og-image.jpg"));

  console.log("og    og-image.jpg (1200x630)");
}

async function main() {
  fs.mkdirSync(imagesDir, { recursive: true });

  await processPhoto({
    source: SOURCES.frango,
    output: "quentinha-frango",
    crop: { left: 40, top: 350, cropWidth: 880, cropHeight: 660 },
    width: 1000,
    height: 750,
    grade: { recomb: WARM, contrast: 1.14, offset: -10, brightness: 1.045, saturation: 1.22, sharpen: 1.15 },
    vignette: 0.38,
    edgeBlur: 2.4,
  });

  await processPhoto({
    source: SOURCES.costela,
    output: "quentinha-costela",
    crop: { left: 30, top: 330, cropWidth: 900, cropHeight: 675 },
    width: 1000,
    height: 750,
    grade: { recomb: WARM_BEEF, contrast: 1.15, offset: -10, brightness: 1.06, saturation: 1.28, sharpen: 1.12 },
    vignette: 0.38,
    edgeBlur: 2.4,
  });

  await processPhoto({
    source: SOURCES.costela,
    output: "hero-quentinha",
    crop: { left: 0, top: 300, cropWidth: 960, cropHeight: 720 },
    width: 1200,
    height: 900,
    grade: { recomb: WARM_BEEF, contrast: 1.15, offset: -10, brightness: 1.065, saturation: 1.3, sharpen: 1.1 },
    vignette: 0.34,
    edgeBlur: 2.6,
  });

  await processPhoto({
    source: SOURCES.salada,
    output: "salada",
    crop: { left: 330, top: 430, cropWidth: 860, cropHeight: 645 },
    width: 1000,
    height: 750,
    grade: { recomb: WARM, contrast: 1.13, offset: -8, brightness: 1.04, saturation: 1.26, sharpen: 1.1 },
    vignette: 0.36,
    edgeBlur: 2.2,
  });

  // A foto do cardápio (frango) é a mais colorida e representa melhor a quentinha completa.
  const ogPhoto = await sharp(path.join(imagesDir, "quentinha-frango.jpg")).png().toBuffer();
  await buildOgImage(ogPhoto);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
