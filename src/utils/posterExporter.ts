import type { CosmeticItem, PaletteSwatch } from '../types/fortnite';
import { copyPngBlobOrDataUrl, loadCanvasImageFast } from './tauriBridge';
import { getCosmeticRawHighRes } from './rarityVisuals';

/**
 * Generates a clean 1920x1080 2D Fortnite Loadout Combo Card PNG
 * showcasing the selected Outfit (or active Edit Style) + ALL 6 Equipped Accessories
 * (Back Bling, Pickaxe, Glider, Kicks, Contrail, Wrap) + Palette + Harmony %.
 */
export async function exportComboShowcasePng(params: {
  outfit: CosmeticItem;
  outfitImageOverride?: string | null;
  accessories: (CosmeticItem | null)[];
  harmonyScore: number;
  palette: PaletteSwatch[];
  totalVbucks: number;
  action?: 'download' | 'clipboard';
}): Promise<void> {
  const {
    outfit,
    outfitImageOverride,
    accessories,
    harmonyScore,
    palette,
    totalVbucks,
    action = 'download',
  } = params;
  const W = 1920;
  const H = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#0B0E14');
  bg.addColorStop(0.5, '#121826');
  bg.addColorStop(1, '#090C12');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const primaryHex = palette[0]?.hex ?? '#00E5FF';
  const secondaryHex = palette[1]?.hex ?? '#FF7B1C';

  const glow1 = ctx.createRadialGradient(480, 540, 40, 480, 540, 540);
  glow1.addColorStop(0, `${primaryHex}55`);
  glow1.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, W, H);

  const glow2 = ctx.createRadialGradient(1420, 320, 40, 1420, 320, 520);
  glow2.addColorStop(0, `${secondaryHex}30`);
  glow2.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, W, H);

  // Left Hero Outfit Card
  ctx.fillStyle = '#10131A';
  ctx.beginPath();
  ctx.roundRect(70, 75, 880, 930, 30);
  ctx.fill();
  ctx.strokeStyle = `${primaryHex}88`;
  ctx.lineWidth = 3;
  ctx.stroke();

  const outfitImg = await loadCanvasImageFast(
    `export-${outfit.id}`,
    outfitImageOverride || getCosmeticRawHighRes(outfit)
  );
  if (outfitImg) {
    const scale = Math.min(810 / outfitImg.width, 820 / outfitImg.height);
    const dw = outfitImg.width * scale;
    const dh = outfitImg.height * scale;
    ctx.drawImage(outfitImg, 70 + (880 - dw) / 2, 75 + (930 - dh) / 2, dw, dh);
  }

  // Right Column Details
  const rightX = 1015;
  ctx.fillStyle = '#00E5FF';
  ctx.font = 'bold 21px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText('VAULTPULSE • 7-SLOT FORTNITE LOADOUT CARD', rightX, 118);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 52px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText(outfit.name.toUpperCase(), rightX, 184, 830);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 22px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText(
    `${outfit.rarityDisplay} • ${outfit.setName ?? outfit.typeDisplay}`,
    rightX,
    224
  );

  ctx.fillStyle = 'rgba(0, 230, 118, 0.18)';
  ctx.beginPath();
  ctx.roundRect(rightX, 250, 255, 56, 14);
  ctx.fill();
  ctx.fillStyle = '#5CFFAC';
  ctx.font = '800 24px "Geist Mono", monospace';
  ctx.fillText(`HARMONY ${harmonyScore || 92}%`, rightX + 22, 287);

  if (totalVbucks > 0) {
    ctx.fillStyle = 'rgba(0, 229, 255, 0.16)';
    ctx.beginPath();
    ctx.roundRect(rightX + 272, 250, 265, 56, 14);
    ctx.fill();
    ctx.fillStyle = '#7DD3FC';
    ctx.fillText(`+${totalVbucks.toLocaleString()} V-BUCKS`, rightX + 292, 287);
  }

  palette.slice(0, 4).forEach((sw, i) => {
    const sx = rightX + i * 145;
    ctx.fillStyle = sw.hex;
    ctx.beginPath();
    ctx.roundRect(sx, 326, 132, 28, 8);
    ctx.fill();
  });

  const slotLabels = ['BACK BLING', 'PICKAXE', 'GLIDER', 'KICKS', 'CONTRAIL', 'WRAP'];
  for (let i = 0; i < 6; i++) {
    const acc = accessories[i] ?? null;
    const col = i % 2;
    const row = Math.floor(i / 2);
    const cx = rightX + col * 422;
    const cy = 382 + row * 194;

    ctx.fillStyle = '#161B24';
    ctx.beginPath();
    ctx.roundRect(cx, cy, 404, 176, 20);
    ctx.fill();
    ctx.strokeStyle = '#283040';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#94A3B8';
    ctx.font = '700 14px "Space Grotesk", system-ui, sans-serif';
    ctx.fillText(slotLabels[i], cx + 20, cy + 30);

    if (acc) {
      const iconImg = await loadCanvasImageFast(`exp-acc-${acc.id}`, getCosmeticRawHighRes(acc));
      if (iconImg) {
        ctx.drawImage(iconImg, cx + 18, cy + 40, 120, 120);
      }
      ctx.fillStyle = '#F0F3F8';
      ctx.font = '800 20px "Space Grotesk", system-ui, sans-serif';
      ctx.fillText(acc.name, cx + 152, cy + 96, 232);
      ctx.fillStyle = '#00E5FF';
      ctx.font = '600 15px "Space Grotesk", system-ui, sans-serif';
      ctx.fillText(acc.rarityDisplay, cx + 152, cy + 124, 232);
    } else {
      ctx.fillStyle = '#475569';
      ctx.font = '600 18px "Space Grotesk", system-ui, sans-serif';
      ctx.fillText('— Empty —', cx + 145, cy + 108);
    }
  }

  ctx.fillStyle = '#64748B';
  ctx.font = '600 17px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText('VaultPulse • Open-Source Fortnite Locker & Combo Companion', rightX, 1005);

  if (action === 'clipboard') {
    await copyPngBlobOrDataUrl(canvas);
    return;
  }

  const link = document.createElement('a');
  link.download = `vaultpulse-combo-${outfit.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
