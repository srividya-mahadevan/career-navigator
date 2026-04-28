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
  HeadingLevel,
} from "docx";
import { saveAs } from "file-saver";
import type { TailoredResume } from "./types";

const FONT = "Calibri";
const BASE = 22; // half-points → 11pt
const NAME_SIZE = 44; // 22pt
const H2_SIZE = 24; // 12pt

function p(text: string, opts: { bold?: boolean; size?: number; spacing?: { before?: number; after?: number } } = {}) {
  return new Paragraph({
    style: "Normal",
    spacing: { line: 276, ...(opts.spacing ?? {}) },
    children: [new TextRun({ text, bold: opts.bold, size: opts.size ?? BASE, font: FONT })],
  });
}

function sectionHeading(text: string) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 200, after: 80, line: 276 },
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
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 100, after: 0, line: 276 },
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

  // Header (Title style)
  children.push(
    new Paragraph({
      style: "Title",
      alignment: AlignmentType.CENTER,
      spacing: { after: 60, line: 240 },
      children: [new TextRun({ text: h.name, bold: true, size: NAME_SIZE, font: FONT })],
    }),
  );
  if (h.title) {
    children.push(
      new Paragraph({
        style: "Normal",
        alignment: AlignmentType.CENTER,
        spacing: { after: 40, line: 240 },
        children: [new TextRun({ text: h.title, size: 22, font: FONT })],
      }),
    );
  }
  if (contact) {
    children.push(
      new Paragraph({
        style: "Normal",
        alignment: AlignmentType.CENTER,
        spacing: { after: 120, line: 240 },
        children: [new TextRun({ text: contact, size: 20, font: FONT, color: "333333" })],
      }),
    );
  }

  if (resume.summary) {
    children.push(sectionHeading("Summary"));
    children.push(p(resume.summary));
  }

  if (resume.experience.length) {
    children.push(sectionHeading("Experience"));
    resume.experience.forEach((role) => {
      const left = `${role.title}${role.company ? ", " + role.company : ""}`;
      const right = `${role.start} – ${role.end}${role.location ? "  •  " + role.location : ""}`;
      children.push(roleHeader(left, right));
      role.bullets.forEach((b) => {
        children.push(
          new Paragraph({
            style: "Normal",
            numbering: { reference: "bullets", level: 0 },
            spacing: { line: 276, after: 20 },
            children: [new TextRun({ text: b, size: BASE, font: FONT })],
          }),
        );
      });
    });
  }

  if (resume.education.length) {
    children.push(sectionHeading("Education"));
    resume.education.forEach((ed) => {
      const left = `${ed.degree}${ed.school ? ", " + ed.school : ""}`;
      const right = `${ed.year ?? ""}${ed.location ? (ed.year ? "  •  " : "") + ed.location : ""}`;
      children.push(roleHeader(left, right.trim()));
    });
  }

  if (resume.skills.length) {
    children.push(sectionHeading("Skills"));
    children.push(p(resume.skills.join(", ")));
  }

  resume.extras?.forEach((ex) => {
    children.push(sectionHeading(ex.heading));
    children.push(p(ex.items.join("  •  ")));
  });

  const doc = new Document({
    creator: "PMM Career Agent",
    description: "",
    title: filename.replace(/\.docx$/i, ""),
    lastModifiedBy: "PMM Career Agent",
    styles: {
      default: { document: { run: { font: FONT, size: BASE } } },
      paragraphStyles: [
        {
          id: "Normal",
          name: "Normal",
          run: { font: FONT, size: BASE },
          paragraph: { spacing: { line: 276 } },
        },
        {
          id: "Title",
          name: "Title",
          basedOn: "Normal",
          next: "Normal",
          quickFormat: true,
          run: { font: FONT, size: NAME_SIZE, bold: true },
          paragraph: { alignment: AlignmentType.CENTER, spacing: { after: 60 } },
        },
        {
          id: "Heading1",
          name: "Heading 1",
          basedOn: "Normal",
          next: "Normal",
          quickFormat: true,
          run: { font: FONT, size: H2_SIZE, bold: true },
          paragraph: { spacing: { before: 200, after: 80 }, outlineLevel: 0 },
        },
        {
          id: "Heading2",
          name: "Heading 2",
          basedOn: "Normal",
          next: "Normal",
          quickFormat: true,
          run: { font: FONT, size: BASE, bold: true },
          paragraph: { spacing: { before: 100, after: 0 }, outlineLevel: 1 },
        },
      ],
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
            // 1-inch margins all sides
            margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 },
          },
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  saveAs(blob, filename.endsWith(".docx") ? filename : `${filename}.docx`);
}
