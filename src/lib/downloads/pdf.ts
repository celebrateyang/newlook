import "server-only";
import type { Locale } from "@/lib/i18n/locale";
import type { SalonGuide } from "@/lib/hairstyles/salon-guides";

function escapePdfText(value: string) {
  return value.replaceAll("\\", "\\\\").replaceAll("(", "\\(").replaceAll(")", "\\)");
}

function wrap(value: string, width = 82) {
  const words = value.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    if (!line || `${line} ${word}`.length <= width) line = line ? `${line} ${word}` : word;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  return lines;
}

export function createSalonGuidePdf(styleName: string, guide: SalonGuide, locale: Locale = "en") {
  const zh = locale === "zh";
  const wrapText = (value: string, width = 82) => zh ? (value.match(new RegExp(`.{1,${Math.floor(width / 2)}}`, "gu")) ?? []) : wrap(value, width);
  const encodeText = (value: string) => zh ? `<${Array.from(value).map(char => char.charCodeAt(0).toString(16).padStart(4, "0")).join("")}>` : `(${escapePdfText(ascii(value))})`;
  const pages: string[][] = [];
  let commands: string[] = [], currentY = 742;
  const ascii = (value: string) => value.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/[^\x20-\x7e\n]/g, "?");
  const line = (text: string, size: number, height: number) => {
    commands.push(`BT /F1 ${size} Tf 54 ${currentY} Td ${encodeText(text)} Tj ET`);
    currentY -= height;
  };
  const newPage = () => {
    if (commands.length) pages.push(commands);
    commands = []; currentY = 742;
    for (const title of wrapText(styleName, 45)) line(title, 20, 25);
    line(zh ? "NEWSELF 理发师沟通指南" : "NEWSELF SALON DISCUSSION GUIDE", 10, 24);
  };
  newPage();
  const addBlock = (heading: string, copy: string) => {
    const lines = wrapText(copy);
    if (currentY < Math.min(600, 40 + lines.length * 13)) newPage();
    line(heading, 12, 18);
    for (const text of lines) {
      if (currentY < 65) { newPage(); line(`${heading}${zh ? "（续）" : " (continued)"}`, 12, 18); }
      line(text, 9, 13);
    }
    currentY -= 14;
  };
  addBlock(zh ? "指南依据" : "Basis", guide.personalized ? (zh ? "根据照片线索和你的偏好，按保守规则提供沟通建议，不能代替理发师现场评估。" : "Photo-based cues and your stated preferences, interpreted through conservative discussion rules. This is not an in-person salon assessment.") : (zh ? "通用发型参考，此结果没有附带个人可实现性评估。" : "General style reference. No personal feasibility assessment is attached to this result."));
  addBlock(zh ? "目标造型" : "Target shape", guide.overview);
  addBlock(zh ? "现实可实现性" : "Real-world fit", guide.feasibility);
  for (const item of guide.instructions) addBlock(item.label, item.detail);
  addBlock(zh ? "一般打理时间参考" : "General styling estimate", zh ? `约 ${guide.dailyStylingMinutes} 分钟。请理发师演示；实际打理时间可能不同。` : `Approximately ${guide.dailyStylingMinutes} minutes. Ask for a demonstration; your routine may differ.`);
  addBlock(zh ? "一般修剪周期参考" : "General maintenance estimate", zh ? `可与理发师讨论约每 ${guide.maintenanceWeeks} 周修剪一次。` : `Discuss refreshing the cut approximately every ${guide.maintenanceWeeks} weeks.`);
  addBlock(zh ? "重要提示" : "Important", zh ? "仅供 AI 效果参考。请理发师评估实际发质、生长方向、发量和头发状况后调整最终尺寸和方案。" : "AI-generated reference. Final measurements should be adjusted by the stylist after assessing the client's actual hair, growth pattern, density, and condition.");
  pages.push(commands);
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(" ")}] /Count ${pages.length} >>`,
    zh ? "<< /Type /Font /Subtype /Type0 /BaseFont /STSong-Light /Encoding /UniGB-UCS2-H /DescendantFonts [<< /Type /Font /Subtype /CIDFontType0 /BaseFont /STSong-Light /CIDSystemInfo << /Registry (Adobe) /Ordering (GB1) /Supplement 4 >> /FontDescriptor << /Type /FontDescriptor /FontName /STSong-Light /Flags 6 /FontBBox [-25 -254 1000 880] /ItalicAngle 0 /Ascent 880 /Descent -120 /CapHeight 880 /StemV 80 >> >>] >>" : "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  pages.forEach((page, i) => {
    const stream = [...page, `BT /F1 8 Tf 54 38 Td ${encodeText(`newself - ${i + 1} / ${pages.length}`)} Tj ET`].join("\n");
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`, `<< /Length ${new TextEncoder().encode(stream).length} >>\nstream\n${stream}\nendstream`);
  });
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => { offsets.push(new TextEncoder().encode(pdf).length); pdf += `${index + 1} 0 obj\n${object}\nendobj\n`; });
  const xrefOffset = new TextEncoder().encode(pdf).length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return new TextEncoder().encode(pdf);
}
