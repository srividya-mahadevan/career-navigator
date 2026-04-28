import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  AlignmentType,
  LevelFormat,
  BorderStyle,
  TabStopType,
  TabStopPosition,
  PageOrientation,
} from "docx";
import { saveAs } from "file-saver";
import type { TailoredResume } from "./types";

const FONT = "Calibri";
const BASE = 23; // half-points → 11.5pt
const NAME_SIZE = 48; // 24pt
const H2_SIZE = 26; // 13pt

function p(text: string, opts: { bold?: boolean; size?: number; spacing?: { before?: number; after?: number } } = {}) {
  return new Paragraph({
    spacing: { line: 276, ...(opts.spacing ?? {}) }, // 1.15 line spacing
    children: [new TextRun({ text, bold: opts.bold, size: opts.size ?? BASE, font: FONT })],
  });
}

function sectionHeading(text: string) {
  return new Paragraph({
    spacing: { before: 160, after: 60, line: 276 },
    border: {
      bottom: { style: BorderStyle.SINGLE, size: 6, color: "000000", space: 1 },
    },
    children: [
      new TextRun({ text: text.toUpperCase(), bold: true, size: H2_SIZE, font: FONT, characterSpacing: 10 }),
    ],
  });
}

function roleHeader(left: string, right: string) {
  return new Paragraph({
    spacing: { before: 80, after: 0, line: 276 },
    tabStops: [{ type: TabStopType.RIGHT, position: TabStopPosition.MAX }],
    children: [
      new TextRun({ text: left, bold: true, size: BASE, font: FONT }),
      new TextRun({ text: "\t" + right, size: BASE, font: FONT }),
    ],
  });
}

export async function exportResumeDocx(resume: TailoredResume, filename: string) {
  const h = resume.header;
  const contact = [h.location, h.email, h.phone, h.linkedin, h.website].filter(Boolean).join("  |  ");

  const children: Paragraph[] = [];

  // Header
  children.push(
    new Paragraph({
      alignment: AlignmentType.LEFT,
      spacing: { after: 40, line: 240 },
      children: [new TextRun({ text: h.name, bold: true, size: NAME_SIZE, font: FONT })],
    }),
  );
  if (h.title) {
    children.push(
      new Paragraph({
        spacing: { after: 40, line: 240 },
        children: [new TextRun({ text: h.title, size: 24, font: FONT })],
      }),
    );
  }
  if (contact) {
    children.push(
      new Paragraph({
        spacing: { after: 80, line: 240 },
        children: [new TextRun({ text: contact, size: 21, font: FONT, color: "333333" })],
      }),
    );
  }

  // Summary
  if (resume.summary) {
    children.push(sectionHeading("Summary"));
    children.push(p(resume.summary));
  }

  // Experience
  if (resume.experience.length) {
    children.push(sectionHeading("Experience"));
    resume.experience.forEach((role) => {
      const left = `${role.title}${role.company ? ", " + role.company : ""}`;
      const right = `${role.start} – ${role.end}${role.location ? "  •  " + role.location : ""}`;
      children.push(roleHeader(left, right));
      role.bullets.forEach((b) => {
        children.push(
          new Paragraph({
            numbering: { reference: "bullets", level: 0 },
            spacing: { line: 276, after: 20 },
            children: [new TextRun({ text: b, size: BASE, font: FONT })],
          }),
        );
      });
    });
  }

  // Education
  if (resume.education.length) {
    children.push(sectionHeading("Education"));
    resume.education.forEach((ed) => {
      const left = `${ed.degree}${ed.school ? ", " + ed.school : ""}`;
      const right = `${ed.year ?? ""}${ed.location ? (ed.year ? "  •  " : "") + ed.location : ""}`;
      children.push(roleHeader(left, right.trim()));
    });
  }

  // Skills
  if (resume.skills.length) {
    children.push(sectionHeading("Skills"));
    children.push(p(resume.skills.join(", ")));
  }

  // Extras
  resume.extras?.forEach((ex) => {
    children.push(sectionHeading(ex.heading));
    children.push(p(ex.items.join("  •  ")));
  });

  const doc = new Document({
    styles: {
      default: { document: { run: { font: FONT, size: BASE } } },
    },
    numbering: {
      config: [
        {
          reference: "bullets",
          levels: [
            {
              level: 0,
              format: LevelFormat.BULLET,
              text: "•",
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 360, hanging: 220 } } },
            },
          ],
        },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: 12240, height: 15840, orientation: PageOrientation.PORTRAIT },
            margin: { top: 504, right: 504, bottom: 504, left: 504 }, // 0.35in = 504 DXA
          },
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  saveAs(blob, filename.endsWith(".docx") ? filename : `${filename}.docx`);
}
