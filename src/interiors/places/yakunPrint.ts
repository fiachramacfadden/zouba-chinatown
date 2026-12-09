// Ya Kuan: everything printed. Two 1024 atlases (room/setup.ts): LIT for lightboxes, displays and signs,
// PAPER for posters, notices and labels. All artwork and wording is invented for this shop.
import type { PrintAtlas, Reg } from '../room/bake';
import { ageSurface, CN_FONT, EN_FONT, fitText } from '../kit';
import { MAROON } from './yakunDims';

const R = (x: number, y: number, w: number, h: number): Reg => ({ x, y, w, h });
export const PAPER = {
  posters: [R(0, 0, 240, 332), R(244, 0, 240, 332), R(488, 0, 240, 332), R(732, 0, 240, 332)],
  licence1: R(508, 336, 150, 212),
  licence2: R(662, 336, 150, 212),
  grade: R(816, 336, 160, 202),
  staff: R(508, 552, 260, 86),
};
type C2 = CanvasRenderingContext2D;

/** Retro illustrated wall posters (original artwork in the spirit of the shop's vintage posters). */
export function poster(c: CanvasRenderingContext2D, w: number, h: number, k: number) {
  const bgs = ['#f3e3c3', '#e9573f', '#2f6b5e', '#f2c14e'];
  const fg = ['#7a1f2b', '#fff4dc', '#fbeed3', '#5a2a1a'];
  c.fillStyle = bgs[k];
  c.fillRect(0, 0, w, h);
  c.fillStyle = fg[k];
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  if (k === 0) {
    c.font = `700 ${Math.round(w * 0.13)}px Georgia,serif`;
    c.fillText('KAYA', w / 2, h * 0.14);
    c.fillText('TOAST', w / 2, h * 0.27);
    c.fillStyle = '#e2b26c';
    c.beginPath();
    c.moveTo(w * 0.2, h * 0.7);
    c.lineTo(w * 0.8, h * 0.7);
    c.lineTo(w * 0.5, h * 0.4);
    c.closePath();
    c.fill();
    c.fillStyle = '#5c8f39';
    c.fillRect(w * 0.27, h * 0.6, w * 0.46, h * 0.03);
    c.fillStyle = '#7a1f2b';
    c.font = `italic 400 ${Math.round(w * 0.07)}px Georgia,serif`;
    c.fillText('since 1944', w / 2, h * 0.86);
  } else if (k === 1) {
    c.font = `700 ${Math.round(w * 0.1)}px ${EN_FONT}`;
    c.fillText('HOW DO YOU', w / 2, h * 0.12);
    c.fillText('LIKE YOUR EGGS?', w / 2, h * 0.22);
    c.fillStyle = '#fff';
    c.beginPath();
    c.ellipse(w * 0.5, h * 0.55, w * 0.3, h * 0.18, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#f6b81c';
    c.beginPath();
    c.arc(w * 0.5, h * 0.55, w * 0.12, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#fff4dc';
    c.font = `500 ${Math.round(w * 0.07)}px ${EN_FONT}`;
    c.fillText('soy sauce · white pepper', w / 2, h * 0.86);
  } else if (k === 2) {
    c.font = `700 ${Math.round(w * 0.16)}px Georgia,serif`;
    c.fillText('KOPI', w / 2, h * 0.16);
    c.fillStyle = '#fbeed3';
    c.beginPath();
    c.ellipse(w * 0.5, h * 0.68, w * 0.32, h * 0.05, 0, 0, Math.PI * 2);
    c.fill();
    c.fillRect(w * 0.33, h * 0.42, w * 0.34, h * 0.24);
    c.fillStyle = '#6b3d1f';
    c.fillRect(w * 0.35, h * 0.43, w * 0.3, h * 0.03);
    c.fillStyle = '#fbeed3';
    c.font = `500 ${Math.round(w * 0.075)}px ${EN_FONT}`;
    c.fillText('the way you like it', w / 2, h * 0.86);
  } else {
    c.fillStyle = '#7a1f2b';
    c.fillRect(w * 0.3, h * 0.12, w * 0.4, w * 0.4);
    c.fillStyle = '#fff';
    c.font = `700 ${Math.round(w * 0.15)}px "Kaiti SC","STKaiti",${CN_FONT}`;
    c.fillText('亞', w / 2, h * 0.12 + w * 0.12);
    c.fillText('寬', w / 2, h * 0.12 + w * 0.29);
    c.fillStyle = '#5a2a1a';
    c.font = `700 ${Math.round(w * 0.08)}px ${EN_FONT}`;
    c.fillText('Ya Kuan Coffeestall', w / 2, h * 0.62);
    c.font = `400 ${Math.round(w * 0.065)}px ${EN_FONT}`;
    c.fillText('Telok Ayer Basin, 1944', w / 2, h * 0.72);
    c.fillText('Far East Square, 1998', w / 2, h * 0.8);
  }
  ageSurface(c, w, h, 0.12, k + 11);
}


/** A framed licence: a bordered certificate with a crest-less heading, typed particulars, a seal and a signature. */
function licence(c: C2, w: number, h: number, title: string, cn: string, no: string, lines: string[]) {
  c.fillStyle = '#f6f2e6';
  c.fillRect(0, 0, w, h);
  c.strokeStyle = '#2f5d8a';
  c.lineWidth = 3;
  c.strokeRect(6, 6, w - 12, h - 12);
  c.lineWidth = 0.8;
  c.strokeRect(10, 10, w - 20, h - 20);
  c.fillStyle = '#1e3a5c';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  fitText(c, title, w / 2, h * 0.14, w - 30, (p) => `700 ${p}px Georgia,serif`, 12);
  fitText(c, cn, w / 2, h * 0.215, w - 30, (p) => `600 ${p}px ${CN_FONT}`, 10);
  c.fillStyle = '#2a2a2a';
  c.textAlign = 'left';
  c.font = `400 6.5px ${EN_FONT}`;
  lines.forEach((t, i) => c.fillText(t, 18, h * 0.32 + i * 10.5));
  c.font = `700 7px "Courier New",monospace`;
  c.fillText(no, 18, h * 0.3 - 9);
  // seal and signature
  c.strokeStyle = 'rgba(170,40,40,0.75)';
  c.lineWidth = 1.5;
  c.beginPath();
  c.arc(w * 0.72, h * 0.8, 15, 0, 7);
  c.stroke();
  c.beginPath();
  c.arc(w * 0.72, h * 0.8, 11, 0, 7);
  c.stroke();
  c.strokeStyle = '#1a2a6a';
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(20, h * 0.84);
  c.bezierCurveTo(32, h * 0.76, 40, h * 0.9, 52, h * 0.8);
  c.bezierCurveTo(58, h * 0.76, 62, h * 0.86, 74, h * 0.82);
  c.stroke();
  ageSurface(c, w, h, 0.1, title.length);
}

/** The hygiene grade card: a large letter on a coloured ground, plain wording, no agency marks. */
function gradeCard(c: C2, w: number, h: number) {
  c.fillStyle = '#f7f6f0';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#1f7a4a';
  c.fillRect(0, 0, w, h * 0.2);
  c.fillStyle = '#ffffff';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  fitText(c, 'FOOD HYGIENE GRADE', w / 2, h * 0.075, w - 16, (p) => `700 ${p}px ${EN_FONT}`, 12);
  fitText(c, '食品卫生等级', w / 2, h * 0.15, w - 16, (p) => `600 ${p}px ${CN_FONT}`, 11);
  c.fillStyle = '#1f7a4a';
  c.font = `700 ${Math.round(h * 0.52)}px Georgia,serif`;
  c.fillText('A', w / 2, h * 0.52);
  c.fillStyle = '#2a2a2a';
  fitText(c, 'Ya Kuan Kaya Toast · 297 South Bridge Rd', w / 2, h * 0.84, w - 16, (p) => `500 ${p}px ${EN_FONT}`, 8);
  fitText(c, 'Valid to 检定有效期至 30 / 06 / 2027', w / 2, h * 0.91, w - 16, (p) => `400 ${p}px ${CN_FONT}`, 7.5);
  ageSurface(c, w, h, 0.08, 4);
}

export function paintPrint(_lit: PrintAtlas, paper: PrintAtlas) {
  PAPER.posters.forEach((r, k) => paper.paint(r, (c, w, h) => poster(c, w, h, k)));
  paper.paint(PAPER.licence1, (c, w, h) => licence(c, w, h, 'FOOD SHOP LICENCE', '食品店执照', 'No. FS-2026-029744', ['Licensee: Ya Kuan Kaya Toast Pte Ltd', 'Premises: 297 South Bridge Road', 'Class: Eating house, 40 seats', 'Valid: 01 Jul 2026 to 30 Jun 2027', 'To be displayed at the premises.']));
  paper.paint(PAPER.licence2, (c, w, h) => licence(c, w, h, 'BUSINESS REGISTRATION', '商业注册证书', 'Reg. 201944297K', ['Name: Ya Kuan Kaya Toast Pte Ltd', 'Activity: Cafes and coffee houses', 'Registered: 14 Mar 1998', 'Address: 297 South Bridge Road', 'This is a computer-generated copy.']));
  paper.paint(PAPER.grade, gradeCard);
  paper.paint(PAPER.staff, (c, w, h) => {
    c.fillStyle = '#f1efe8';
    c.fillRect(0, 0, w, h);
    c.fillStyle = MAROON;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    fitText(c, 'STAFF ONLY', w / 2, h * 0.34, w * 0.9, (p) => `700 ${p}px ${EN_FONT}`, 30);
    fitText(c, '员工专用 · 闲人免进', w / 2, h * 0.73, w * 0.9, (p) => `500 ${p}px ${CN_FONT}`, 22);
  });
}
