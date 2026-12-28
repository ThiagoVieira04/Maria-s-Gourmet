/**
 * Prepara os assets locais do projeto: logo otimizada, ícones do PWA e fotos
 * ilustrativas do cardápio de exemplo (Unsplash License — uso comercial livre).
 *
 * Uso: node scripts/prepare-assets.mjs
 * As imagens resultantes ficam versionadas em public/, então este script só
 * precisa ser executado novamente se quiser trocar as fotos ilustrativas.
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const root = process.cwd();
const publicDir = path.join(root, "public");
const imagesDir = path.join(publicDir, "images");
const brandDir = path.join(publicDir, "brand");
const iconsDir = path.join(publicDir, "icons");
for (const dir of [imagesDir, brandDir, iconsDir]) fs.mkdirSync(dir, { recursive: true });

const _WINE = "#3b0910";
const GOLD = "#e2ad4f";
const CREAM = "#fff6e8";

const photos = [
  ["hero-quentinha", "photo-1734771146123-b3bfa6e0fdd0", 1600, 1200],
  ["quentinha-acebolada", "photo-1516714435131-44d6b64dc6a2", 1000, 750],
  ["quentinha-frango", "photo-1762631934518-f75e233413ca", 1000, 750],
  ["quentinha-costela", "photo-1720508369404-32190186d156", 1000, 750],
  ["quentinha-parmegiana", "photo-1632778149955-e80f8ceca2e8", 1000, 750],
  ["quentinha-vegetariana", "photo-1666819691822-29a09f0992e5", 1000, 750],
  ["porcao-batata", "photo-1630384060421-cb20d0e0649d", 1000, 750],
  ["porcao-mandioca", "photo-1723549645155-28f8b2471366", 1000, 750],
  ["refrigerante", "photo-1576525384682-da7beb2be702", 1000, 750],
  ["suco-laranja", "photo-1642604395424-0f47794b240a", 1000, 750],
  ["agua", "photo-1637509158111-dfa3f0b672dd", 1000, 750],
  ["sobremesa-pudim", "photo-1702728052103-69473aa7ed77", 1000, 750],
  ["sobremesa-mousse", "photo-1606673993554-a5f993a16e0d", 1000, 750],
  ["combo", "photo-1609710219171-f86ae613c8d8", 1000, 750],
];

async function downloadPhoto([name, id, width, height]) {
  const url = `https://images.unsplash.com/${id}?auto=format&fit=max&w=${width * 2}&q=85`;
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (MariaGourmet asset prep)" } });
  if (!res.ok) throw new Error(`Falha ao baixar ${name}: HTTP ${res.status}`);
  const buffer = Buffer.from(await res.arrayBuffer());
  const out = path.join(imagesDir, `${name}.jpg`);
  await sharp(buffer)
    .rotate()
    .resize(width, height, { fit: "cover", position: "attention" })
    .modulate({ saturation: 1.04, brightness: 1.02 })
    .jpeg({ quality: 82, mozjpeg: true })
    .toFile(out);
  console.log(`foto  ${name}.jpg`);
}

async function prepareLogo() {
  const source = path.join(brandDir, "logo-original.jpeg");
  const meta = await sharp(source).metadata();

  await sharp(source).resize(900, 900, { fit: "cover" }).webp({ quality: 88 }).toFile(path.join(brandDir, "logo.webp"));
  await sharp(source).resize(900, 900, { fit: "cover" }).jpeg({ quality: 88, mozjpeg: true }).toFile(path.join(brandDir, "logo.jpg"));

  for (const size of [192, 512]) {
    await sharp(source)
      .resize(size, size, { fit: "cover" })
      .png()
      .toFile(path.join(iconsDir, `icon-${size}.png`));
  }

  // Maskable: fundo vinho + logo menor, respeitando a zona segura de 80%.
  const inner = 400;
  const maskable = await sharp(source).resize(inner, inner, { fit: "cover" }).png().toBuffer();
  await sharp({ create: { width: 512, height: 512, channels: 4, background: "#4a0c13" } })
    .composite([{ input: maskable, left: (512 - inner) / 2, top: (512 - inner) / 2 }])
    .png()
    .toFile(path.join(iconsDir, "icon-maskable-512.png"));

  // Apple touch icon com margem vinho.
  const appleInner = 164;
  const apple = await sharp(source).resize(appleInner, appleInner, { fit: "cover" }).png().toBuffer();
  await sharp({ create: { width: 180, height: 180, channels: 4, background: "#4a0c13" } })
    .composite([{ input: apple, left: 8, top: 8 }])
    .png()
    .toFile(path.join(iconsDir, "apple-touch-icon.png"));

  await sharp(source).resize(64, 64, { fit: "cover" }).png().toFile(path.join(publicDir, "favicon.png"));
  await sharp(source).resize(32, 32, { fit: "cover" }).png().toFile(path.join(iconsDir, "favicon-32.png"));

  // Open Graph 1200x630
  const logoOg = await sharp(source).resize(390, 390, { fit: "cover" }).png().toBuffer();
  const ogSvg = Buffer.from(`
    <svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="g" cx="80%" cy="20%" r="90%">
          <stop offset="0%" stop-color="#7c1a25"/>
          <stop offset="60%" stop-color="#4a0c13"/>
          <stop offset="100%" stop-color="#26060a"/>
        </radialGradient>
      </defs>
      <rect width="1200" height="630" fill="url(#g)"/>
      <circle cx="996" cy="318" r="255" fill="none" stroke="${GOLD}" stroke-opacity="0.35" stroke-width="2"/>
      <circle cx="996" cy="318" r="278" fill="none" stroke="${GOLD}" stroke-opacity="0.18" stroke-width="1"/>
      <text x="80" y="235" font-family="Georgia, 'Times New Roman', serif" font-size="86" font-weight="700" fill="${CREAM}">Maria's Gourmet</text>
      <text x="84" y="300" font-family="Arial, sans-serif" font-size="30" letter-spacing="4" fill="${GOLD}">QUENTINHAS CASEIRAS • R$ 12</text>
      <text x="84" y="375" font-family="Arial, sans-serif" font-size="27" fill="${CREAM}" fill-opacity="0.86">Faça seu pedido pelo nosso link e receba</text>
      <text x="84" y="413" font-family="Arial, sans-serif" font-size="27" fill="${CREAM}" fill-opacity="0.86">no conforto do seu lar.</text>
      <text x="84" y="525" font-family="Arial, sans-serif" font-size="25" fill="${GOLD}">Piabetá • Magé/RJ</text>
    </svg>
  `);
  await sharp(ogSvg)
    .composite([{ input: logoOg, left: 740, top: 120 }])
    .jpeg({ quality: 86, mozjpeg: true })
    .toFile(path.join(publicDir, "og-image.jpg"));

  console.log(`logo  ${meta.width}x${meta.height} → ícones e OG gerados`);
}

async function main() {
  await prepareLogo();
  const failures = [];
  for (const photo of photos) {
    try {
      await downloadPhoto(photo);
    } catch (error) {
      failures.push(`${photo[0]}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (failures.length) {
    console.error("Algumas fotos falharam:\n" + failures.join("\n"));
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
