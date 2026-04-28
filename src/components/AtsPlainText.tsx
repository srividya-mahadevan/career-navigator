import type { TailoredResume } from "@/lib/types";

export default function AtsPlainText({ resume }: { resume: TailoredResume }) {
  const h = resume.header;
  const contact = [h.location, h.email, h.phone, h.linkedin, h.website].filter(Boolean).join(" · ");
  const lines: string[] = [];
  lines.push(h.name.toUpperCase());
  if (h.title) lines.push(h.title);
  if (contact) lines.push(contact);
  lines.push("");

  if (resume.summary) {
    lines.push("SUMMARY");
    lines.push(resume.summary);
    lines.push("");
  }

  if (resume.experience.length) {
    lines.push("EXPERIENCE");
    resume.experience.forEach((r) => {
      const head = `${r.title} — ${r.company}${r.location ? ", " + r.location : ""} (${r.start} – ${r.end})`;
      lines.push(head);
      r.bullets.forEach((b) => lines.push(`- ${b}`));
      lines.push("");
    });
  }

  if (resume.education.length) {
    lines.push("EDUCATION");
    resume.education.forEach((ed) => {
      const right = [ed.year, ed.location].filter(Boolean).join(" · ");
      lines.push(`${ed.degree}, ${ed.school}${right ? "  (" + right + ")" : ""}`);
    });
    lines.push("");
  }

  if (resume.skills.length) {
    lines.push("SKILLS");
    lines.push(resume.skills.join(", "));
    lines.push("");
  }

  resume.extras?.forEach((ex) => {
    lines.push(ex.heading.toUpperCase());
    lines.push(ex.items.join(", "));
    lines.push("");
  });

  return (
    <pre className="font-mono text-[12px] leading-[1.55] text-slate-900 whitespace-pre-wrap bg-white border border-slate-200 rounded-md p-6 max-w-[8.5in] mx-auto">
{lines.join("\n").trimEnd()}
    </pre>
  );
}
