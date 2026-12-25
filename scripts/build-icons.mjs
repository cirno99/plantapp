#!/usr/bin/env node
/** 生成 PWA 图标与 favicon（使用 sharp 把自绘 SVG 渲染为 PNG） */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const staticDir = path.join(ROOT, 'static');
const iconsDir = path.join(staticDir, 'icons');
fs.mkdirSync(iconsDir, { recursive: true });

const standardSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#fbf6e9"/>
      <stop offset="0.55" stop-color="#e3efdd"/>
      <stop offset="1" stop-color="#c6dcbc"/>
    </linearGradient>
    <linearGradient id="hill" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#a2c394"/>
      <stop offset="1" stop-color="#5e8c50"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="116" fill="url(#bg)"/>
  <circle cx="372" cy="140" r="54" fill="#fae3a3"/>
  <circle cx="372" cy="140" r="34" fill="#eeb944"/>
  <circle cx="358" cy="126" r="11" fill="#fbe9b7" opacity="0.8"/>
  <path d="M0 420c90-56 180-70 270-42s170 44 242 14v120H0Z" fill="#c6dcbc"/>
  <path d="M0 456c96-44 190-40 280-8s168 30 232 6v58H0Z" fill="url(#hill)"/>
  <path d="M256 414V228" stroke="#46713d" stroke-width="22" stroke-linecap="round"/>
  <path d="M256 292c0-76-50-124-124-134 0 76 50 124 124 134Z" fill="#5e8c50"/>
  <path d="M262 256c0-66 44-108 112-118 0 66-44 108-112 118Z" fill="#7da76b"/>
  <path d="M256 238V132" stroke="#46713d" stroke-width="12" stroke-linecap="round" opacity="0.7"/>
  <g transform="translate(256 112)">
    <ellipse cx="0" cy="-34" rx="22" ry="30" transform="rotate(-38)" fill="#e38b97"/>
    <ellipse cx="0" cy="-34" rx="22" ry="30" transform="rotate(38)" fill="#ecadb9"/>
    <ellipse cx="0" cy="-38" rx="22" ry="31" transform="rotate(0)" fill="#f6d1da"/>
    <ellipse cx="-22" cy="-6" rx="20" ry="27" transform="rotate(-72)" fill="#ecadb9"/>
    <ellipse cx="22" cy="-6" rx="20" ry="27" transform="rotate(72)" fill="#e38b97"/>
    <circle cx="0" cy="-8" r="19" fill="#f5cf6b"/>
    <circle cx="0" cy="-8" r="9" fill="#dda02d"/>
  </g>
  <circle cx="140" cy="366" r="10" fill="#f5cf6b"/>
  <circle cx="388" cy="356" r="12" fill="#f6d1da"/>
  <circle cx="344" cy="396" r="8" fill="#f5cf6b"/>
</svg>`;

const maskableSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#5e8c50"/>
      <stop offset="1" stop-color="#365a31"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" fill="url(#bg)"/>
  <circle cx="256" cy="256" r="188" fill="#fbf8f1" opacity="0.16"/>
  <path d="M256 392V232" stroke="#e3efdd" stroke-width="20" stroke-linecap="round"/>
  <path d="M256 300c0-64-42-104-104-112 0 64 42 104 104 112Z" fill="#c6dcbc"/>
  <path d="M262 268c0-56 38-92 96-100 0 56-38 92-96 100Z" fill="#e3efdd"/>
  <g transform="translate(256 206)">
    <ellipse cx="0" cy="-27" rx="18" ry="25" transform="rotate(-40)" fill="#ecadb9"/>
    <ellipse cx="0" cy="-27" rx="18" ry="25" transform="rotate(40)" fill="#e38b97"/>
    <ellipse cx="0" cy="-30" rx="18" ry="26" fill="#f6d1da"/>
    <ellipse cx="-17" cy="-4" rx="16" ry="22" transform="rotate(-72)" fill="#e38b97"/>
    <ellipse cx="17" cy="-4" rx="16" ry="22" transform="rotate(72)" fill="#ecadb9"/>
    <circle cx="0" cy="-6" r="15" fill="#f5cf6b"/>
    <circle cx="0" cy="-6" r="7" fill="#dda02d"/>
  </g>
</svg>`;

fs.writeFileSync(path.join(staticDir, 'favicon.svg'), standardSvg);

async function render(svg, size, out) {
	await sharp(Buffer.from(svg)).resize(size, size).png().toFile(out);
	console.log('生成', path.relative(ROOT, out));
}

await render(standardSvg, 192, path.join(iconsDir, 'icon-192.png'));
await render(standardSvg, 512, path.join(iconsDir, 'icon-512.png'));
await render(maskableSvg, 512, path.join(iconsDir, 'icon-maskable-512.png'));
await render(standardSvg, 180, path.join(staticDir, 'apple-touch-icon.png'));
