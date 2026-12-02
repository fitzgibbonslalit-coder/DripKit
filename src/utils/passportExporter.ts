import type { CosmeticItem, EpicFullDashboard } from '../types/fortnite';
import { copyPngBlobOrDataUrl, loadCanvasImageFast } from './tauriBridge';
import { getCosmeticRawHighRes } from './rarityVisuals';

export async function exportAccountPassportPng(
  dash: EpicFullDashboard,
  heroOutfit: CosmeticItem | null,
  action: 'download' | 'clipboard' = 'download'
): Promise<void> {
  const W = 1920;
  const H = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Stitch Dark Obsidian Background
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#0B0E14');
  bg.addColorStop(0.5, '#121826');
  bg.addColorStop(1, '#0A0D13');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle Ember & Cyan Radial Glows
  const g1 = ctx.createRadialGradient(420, 540, 40, 420, 540, 560);
  g1.addColorStop(0, 'rgba(0, 229, 255, 0.22)');
  g1.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, W, H);

  const g2 = ctx.createRadialGradient(1480, 260, 40, 1480, 260, 560);
  g2.addColorStop(0, 'rgba(255, 123, 28, 0.20)');
  g2.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, W, H);

  // Left Character Showcase Frame
  ctx.fillStyle = '#10131A';
  ctx.beginPath();
  ctx.roundRect(65, 70, 680, 940, 28);
  ctx.fill();
  ctx.strokeStyle = '#283040';
  ctx.lineWidth = 3;
  ctx.stroke();

  if (heroOutfit) {
    try {
      const rawUrl = getCosmeticRawHighRes(heroOutfit);
      if (rawUrl) {
        const img = await loadCanvasImageFast(`pass-${heroOutfit.id}`, rawUrl);
        if (img) {
          const scale = Math.min(620 / img.width, 760 / img.height);
          const dw = img.width * scale;
          const dh = img.height * scale;
          ctx.drawImage(img, 65 + (680 - dw) / 2, 110 + (780 - dh) / 2, dw, dh);
        }
      }
    } catch {
      // ignore
    }

    ctx.fillStyle = '#00E5FF';
    ctx.font = 'bold 20px "Space Grotesk", system-ui, sans-serif';
    ctx.fillText('ACTIVE LOBBY SKIN', 105, 935);
    ctx.fillStyle = '#F0F3F8';
    ctx.font = 'bold 34px "Space Grotesk", system-ui, sans-serif';
    ctx.fillText(heroOutfit.name.toUpperCase(), 105, 976, 600);
  }

  // Right Telemetry Column
  const rx = 805;
  ctx.fillStyle = '#FF7B1C';
  ctx.font = 'bold 22px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText('VAULTPULSE • FORTNITE ACCOUNT PASSPORT', rx, 120);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 64px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText(dash.displayName.toUpperCase(), rx, 195, 1020);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 24px "Geist Mono", monospace';
  ctx.fillText(
    `SEASON LVL ${dash.seasonLevel}  •  ACCOUNT LVL ${dash.accountLevel.toLocaleString()}  •  CROWNED WINS ${dash.crownedWins}`,
    rx,
    242
  );

  // 4 Big KPI Boxes
  const overall = dash.brStats.find((s) => s.modeId === 'all');
  const topRank = dash.rankedTracks[0];
  const cards = [
    {
      title: 'LOCKER VALUE',
      val: `${dash.valuation.totalVbucksValue.toLocaleString()} V`,
      sub: `${dash.valuation.outfitsCount} Skins • ${dash.valuation.exclusiveItemsCount} Exclusives`,
      accent: '#00E5FF',
    },
    {
      title: 'TOP RANKED',
      val: topRank ? topRank.divisionNameEn.toUpperCase() : 'UNRANKED',
      sub: topRank ? `${topRank.modeEn} (${topRank.progressPct}%)` : 'Battle Royale',
      accent: topRank?.divisionColor ?? '#FF7B1C',
    },
    {
      title: 'LIFETIME K/D & WINS',
      val: overall ? `${overall.kd.toFixed(2)} K/D` : '—',
      sub: overall ? `${overall.wins.toLocaleString()} Wins (${overall.winrate}% WR)` : 'Stats Private',
      accent: '#00E676',
    },
    {
      title: 'WALLET & STW',
      val: `${dash.vbucksTotal.toLocaleString()} V-BUCKS`,
      sub: dash.stwFounder ? '★ STW Founder Account' : `${dash.refundCredits}/3 Refund Tickets`,
      accent: '#EC4899',
    },
  ];

  cards.forEach((c, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const bx = rx + col * 530;
    const by = 290 + row * 245;

    ctx.fillStyle = '#161B24';
    ctx.beginPath();
    ctx.roundRect(bx, by, 505, 220, 22);
    ctx.fill();
    ctx.strokeStyle = c.accent;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#94A3B8';
    ctx.font = 'bold 18px "Space Grotesk", system-ui, sans-serif';
    ctx.fillText(c.title, bx + 28, by + 48);

    ctx.fillStyle = '#F0F3F8';
    ctx.font = '900 44px "Geist Mono", monospace';
    ctx.fillText(c.val, bx + 28, by + 118, 450);

    ctx.fillStyle = c.accent;
    ctx.font = '600 20px "Space Grotesk", system-ui, sans-serif';
    ctx.fillText(c.sub, bx + 28, by + 172, 450);
  });

  // Bottom Arsenal Bar
  ctx.fillStyle = '#161B24';
  ctx.beginPath();
  ctx.roundRect(rx, 800, 1035, 210, 22);
  ctx.fill();
  ctx.strokeStyle = '#283040';
  ctx.lineWidth = 2;
  ctx.stroke();

  const counts = [
    ['OUTFITS', dash.valuation.outfitsCount],
    ['PICKAXES', dash.valuation.pickaxesCount],
    ['BACK BLINGS', dash.valuation.backblingsCount],
    ['GLIDERS', dash.valuation.glidersCount],
    ['EMOTES', dash.valuation.emotesCount],
    ['PAST SEASONS', dash.pastSeasons.length],
  ] as const;

  counts.forEach(([lbl, num], i) => {
    const ix = rx + 35 + i * 168;
    ctx.fillStyle = '#94A3B8';
    ctx.font = 'bold 15px "Space Grotesk", system-ui, sans-serif';
    ctx.fillText(lbl, ix, 865);
    ctx.fillStyle = '#00E5FF';
    ctx.font = '900 40px "Geist Mono", monospace';
    ctx.fillText(String(num), ix, 930);
  });

  if (action === 'clipboard') {
    await copyPngBlobOrDataUrl(canvas);
    return;
  }

  const link = document.createElement('a');
  link.download = `vaultpulse-passport-${dash.displayName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
